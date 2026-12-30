# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes of a campaign's roster: its members (``docs/design/api.md``)."""

from typing import TYPE_CHECKING, Annotated, Final
from uuid import UUID

from fastapi import APIRouter, HTTPException, Path, Request, Response
from pydantic import Field
from starlette.status import (
    HTTP_200_OK,
    HTTP_201_CREATED,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
    HTTP_503_SERVICE_UNAVAILABLE,
)

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.entities import refusal_to_overwrite
from whatshisname.api.problems import (
    MEMBER_IS_LINKED,
    NO_SUCH_USER,
    REQUEST_ID_REUSED,
    USER_HAS_A_MEMBER,
    USERNAME_WAITED_FOR,
    ProblemError,
)
from whatshisname.api.reads import DatabaseDep, answer, position_from_text, position_text
from whatshisname.api.schemas import (
    Answer,
    ChangedSince,
    Member,
    MemberIsLinked,
    MemberToAdd,
    MemberToCorrect,
    NoSuchUser,
    PlainProblem,
    RefusedMemberFields,
    RequestIdReused,
    UserHasAMember,
    UsernameWaitedFor,
)
from whatshisname.api.writes import CANNOT_SAVE, saving, sent_request
from whatshisname.storage.changes import RequestIdReusedError
from whatshisname.storage.entities import ChangedSinceError
from whatshisname.storage.members import (
    CORRECTABLE,
    LinkRefusedError,
    MemberCorrection,
    NewMember,
    NoSuchMemberError,
    NoSuchUserError,
    UserHasAMemberError,
    UsernameWaitedForError,
    find_member,
    find_member_added_by,
    find_members,
    is_part_of,
)
from whatshisname.storage.members import add_member as save_member
from whatshisname.storage.members import correct_member as save_correction
from whatshisname.storage.reading import read_notebook

if TYPE_CHECKING:
    from whatshisname.storage.engines import Database
    from whatshisname.storage.members import Correctable

NO_SUCH_MEMBER: Final = "There is no such member in this campaign"

_NOT_THERE: Final = Annotated[PlainProblem | NoSuchUser, Field(discriminator="type")]
"""What a route that links a user answers when something it was asked for does not exist."""

MemberId = Annotated[UUID, Path()]
"""A member's identifier, from the address only, as ``CampaignId`` is."""

members_router = APIRouter(prefix="/members")
"""The members; ``campaign_router`` includes it."""


@members_router.get("")
def read_members(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[Member]]:
    """Give the campaign's members in the order they were added, the archived ones too."""
    with read_notebook(database) as reading:
        existing_campaign(reading.connection, campaign_id)
        members = [
            Member.model_validate(each) for each in find_members(reading.connection, campaign_id)
        ]
        return answer(reading.position, members)


@members_router.post(
    "",
    status_code=HTTP_201_CREATED,
    responses={
        HTTP_200_OK: {
            "model": Answer[Member],
            "description": "The same request added them before; this is the member as they are now",
        },
        HTTP_404_NOT_FOUND: {
            "model": _NOT_THERE,
            "description": "There is no such campaign, or no such user to link; nothing is saved",
        },
        HTTP_409_CONFLICT: {
            "model": Annotated[
                RequestIdReused[Member] | UserHasAMember | UsernameWaitedFor,
                Field(discriminator="type"),
            ],
            "description": "Another request with this request_id was saved before, and this is "
            "the member it added, or null when it added none or one in a campaign the user is "
            "not part of; or the user to link has a member in the campaign, or another member "
            "waits for the same name, and this is that member; nothing is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def add_member(
    campaign_id: CampaignId,
    new: MemberToAdd,
    request: Request,
    response: Response,
    database: DatabaseDep,
) -> Answer[Member]:
    """Add a member to the campaign, once however often the request arrives.

    With a user, that user is part of the campaign from their next request on.
    With a name to wait for that a user has already, that is their user.
    """
    user_id = request.user.user_id
    linked_to = new.user_id if "user_id" in new.model_fields_set else None
    waits_for = new.waits_for if "waits_for" in new.model_fields_set else None
    try:
        with saving():
            added = save_member(
                database,
                NewMember(campaign_id, new.name, linked_to, waits_for),
                user_id=user_id,
                request=sent_request(f"/campaigns/{campaign_id}/members", new),
            )
    except RequestIdReusedError as earlier:
        raise _refusal_of_another(database, earlier, user_id) from earlier
    except LinkRefusedError as refused:
        raise _refusal_to_link(refused) from refused
    if added.already_saved:
        response.status_code = HTTP_200_OK
    return _read_member(database, campaign_id, added.member_id)


@members_router.patch(
    "/{member_id}",
    responses={
        HTTP_404_NOT_FOUND: {
            "model": _NOT_THERE,
            "description": "There is no such campaign, no such member, or no such user to link; "
            "nothing is saved",
        },
        HTTP_409_CONFLICT: {
            "model": Annotated[
                ChangedSince[RefusedMemberFields]
                | UserHasAMember
                | UsernameWaitedFor
                | MemberIsLinked,
                Field(discriminator="type"),
            ],
            "description": "A field to correct was changed after based_on; or the user to link "
            "has a member in the campaign, or another member waits for the same name, and this "
            "is that member; or the member is linked to another user, to unlink first; nothing "
            "is saved",
        },
        HTTP_503_SERVICE_UNAVAILABLE: {"description": CANNOT_SAVE},
    },
)
def correct_member(
    campaign_id: CampaignId,
    member_id: MemberId,
    correction: MemberToCorrect,
    request: Request,
    database: DatabaseDep,
) -> Answer[Member]:
    """Rename a member of the campaign, link or unlink their user, archive them or bring them back.

    Without a user they can wait for one who has not logged in yet. Nothing is
    saved when someone else changed one of the fields since the user read it.
    """
    fields: dict[Correctable, str | UUID | bool | None] = {
        name: getattr(correction, name)
        for name in CORRECTABLE
        if name in correction.model_fields_set
    }
    based_on = position_from_text(correction.based_on)
    try:
        with saving():
            save_correction(
                database,
                MemberCorrection(campaign_id, member_id, fields, based_on),
                user_id=request.user.user_id,
            )
    except NoSuchMemberError as error:
        raise HTTPException(HTTP_404_NOT_FOUND, NO_SUCH_MEMBER) from error
    except ChangedSinceError as changed:
        refused = RefusedMemberFields.model_validate(changed.present)
        raise refusal_to_overwrite(changed, refused) from changed
    except LinkRefusedError as refusal:
        raise _refusal_to_link(refusal) from refusal
    return _read_member(database, campaign_id, member_id)


def _read_member(database: Database, campaign_id: UUID, member_id: UUID) -> Answer[Member]:
    """Answer with a member who was just saved, as they are now.

    Whether the user is part of the campaign is not asked again: they may have
    just put themselves out.
    """
    with read_notebook(database) as reading:
        member = find_member(reading.connection, campaign_id, member_id)
        return answer(reading.position, Member.model_validate(member))


def _refusal_to_link(refused: LinkRefusedError) -> ProblemError:
    """Say why a member cannot be linked or wait, and show the other member in the way."""
    if isinstance(refused, NoSuchUserError):
        return ProblemError(
            NoSuchUser(type=NO_SUCH_USER, title="There is no such user", status=HTTP_404_NOT_FOUND)
        )
    if isinstance(refused, UserHasAMemberError):
        return ProblemError(
            UserHasAMember(
                type=USER_HAS_A_MEMBER,
                title="The user has a member in this campaign",
                status=HTTP_409_CONFLICT,
                position=position_text(refused.position),
                data=Member.model_validate(refused.member),
            )
        )
    if isinstance(refused, UsernameWaitedForError):
        return ProblemError(
            UsernameWaitedFor(
                type=USERNAME_WAITED_FOR,
                title="Another member of this campaign waits for that name",
                status=HTTP_409_CONFLICT,
                position=position_text(refused.position),
                data=Member.model_validate(refused.member),
            )
        )
    return ProblemError(
        MemberIsLinked(
            type=MEMBER_IS_LINKED,
            title="The member is linked to another user",
            status=HTTP_409_CONFLICT,
        )
    )


def _refusal_of_another(
    database: Database, earlier: RequestIdReusedError, user_id: UUID
) -> ProblemError:
    """Refuse a request with the identifier of another, and show the member that one added.

    Not when it added something else, or a member of a campaign that the user
    is not part of any more.
    """
    with read_notebook(database) as reading:
        member = find_member_added_by(reading.connection, earlier.number)
        shown = None
        if member is not None and is_part_of(reading.connection, member["campaign_id"], user_id):
            shown = Member.model_validate(member)
        return ProblemError(
            RequestIdReused[Member](
                type=REQUEST_ID_REUSED,
                title="Another request with this request_id was saved before",
                status=HTTP_409_CONFLICT,
                position=position_text(reading.position),
                data=shown,
            )
        )
