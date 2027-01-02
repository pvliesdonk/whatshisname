# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Shapes of what the API sends and receives."""

import re
from datetime import date, datetime
from typing import Annotated, Any, Final, Literal, Self
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    PlainSerializer,
    model_validator,
)
from pydantic.json_schema import SkipJsonSchema

from whatshisname.domain.mentions import KEY, new_mentioned_in
from whatshisname.storage.values import moment_text


def _without_default(schema: dict[str, Any]) -> None:
    """Describe a member that is left out when it has no value, not sent as null."""
    del schema["default"]


class Health(BaseModel):
    """That the server is up, and nothing else."""

    status: Literal["up"]


class User(BaseModel):
    """The user asking, whether or not they have a member in a campaign.

    ``id`` is the user's own identifier, never a member's: a member who is
    linked to this user has it as their ``user_id``. ``name`` is what the login
    calls the user. ``subject`` is what the login service knows them by, and
    is given to that user only. ``preferred_username`` is the claim of that
    name at their last login, null when there is none. ``is_admin`` says
    whether the operator named them as an admin, and ``notebook_has_admin``
    whether any user is one: someone named who has not logged in yet is not.
    """

    id: UUID
    name: str
    subject: str
    preferred_username: str | None
    is_admin: bool
    notebook_has_admin: bool


class VersionInfo(BaseModel):
    """Which software is answering, and which version of it."""

    name: str
    version: str


class Answer[Data](BaseModel):
    """What every read of the notebook's data answers (``docs/design/api.md``, The envelope)."""

    # Pydantic leaves the docstring out of the description of Answer[...].
    position: str = Field(
        description="Up to which change the data is true: a text to keep and hand back, not to read"
    )
    data: Data


class Page[Data](Answer[list[Data]]):
    """A part of what is too long to give whole (``docs/design/api.md``, The history)."""

    next: str | None = Field(
        description="What to ask for the next page with, as cursor and without after; "
        "null on the last page"
    )


class Campaign(BaseModel):
    """A campaign of the group's.

    ``next_session_number`` is the number a session started now gets: the one
    after the latest session's, or ``first_session_number`` when there is none.
    """

    id: UUID
    name: str
    archived: bool
    first_session_number: int
    next_session_number: int


class CorrectedCampaign(BaseModel):
    """A campaign once it is corrected, as ``Campaign`` has it to whoever is part of it.

    ``first_session_number`` and ``next_session_number`` are null for an admin
    who is not, and for nobody else.
    """

    id: UUID
    name: str
    archived: bool
    first_session_number: int | None
    next_session_number: int | None


class CampaignForAdmin(BaseModel):
    """What an admin sees of a campaign, whether they are part of it or not.

    ``members`` is how many members it has that are not archived, and
    ``linked_members`` how many of those have a user: when it is 0, nobody can
    open the campaign.
    """

    id: UUID
    name: str
    archived: bool
    members: int
    linked_members: int


class List(BaseModel):
    """A list of a campaign's. The lists come in the order of their ``place``.

    ``has_nesting`` says whether a client shows which of its entities is below
    which.
    """

    id: UUID
    name: str
    place: int
    has_checkbox: bool
    has_nesting: bool
    archived: bool


class Member(BaseModel):
    """A member of a campaign's, one of the group.

    ``user_id`` is the user they log in as, null for a member without one.
    ``waits_for`` is the ``preferred_username`` that a member without a user
    waits for, null when they wait for none.
    """

    id: UUID
    name: str
    user_id: UUID | None
    waits_for: str | None
    archived: bool


class UserWithName(BaseModel):
    """A user as a person can tell them from others.

    ``name`` and ``preferred_username`` are the claims of those names at the
    user's last login, exactly as the login service gave them, each null when
    it gave none; one of the two is there.
    """

    id: UUID
    name: str | None
    preferred_username: str | None


class UserToLink(UserWithName):
    """A user whom a member of the campaign can be linked to.

    ``name`` and ``preferred_username`` are the claims of those names at the
    user's last login, exactly as the login service gave them, each null when
    it gave none; one of the two is there. ``member`` is the member the user
    has in this campaign, archived or not, and null when they have none: a
    user with one cannot be linked to another.
    """

    member: Member | None


class Entity(BaseModel):
    """An entity of a campaign's.

    ``summary`` is one line that says what it is now, empty when nobody wrote one.
    ``parent_id`` is the entity of the same list that it is directly below, null
    when it is below none.
    ``latest_session_number`` is the present number of the latest session its
    journal has an entry for, null when nobody wrote about it.
    """

    id: UUID
    list_id: UUID
    title: str
    summary: str
    parent_id: UUID | None
    latest_session_number: int | None


class Writer(BaseModel):
    """A user who wrote an entry, as one of the members they had in the campaign.

    ``name`` is what the member they had as they wrote is called now, null when
    they had none.
    """

    user_id: UUID
    name: str | None


class MentionedEntity(BaseModel):
    """An entity that a text mentions, whatever its list.

    Its mention is ``@[e:<id>]`` in the text. ``title`` is what it is called now.
    """

    id: UUID
    title: str


class Entry(BaseModel):
    """What an entity's journal says for one session.

    ``session_number`` is the present number of the session. ``text`` is as it
    is stored, and ``mentioned_entities`` has each entity that it mentions
    once, in the order in which they first come. ``written_by`` has each user
    who added to the entry or corrected it, in the order in which they first
    did: once, or once for each member they had as they did.
    """

    id: UUID
    session_id: UUID
    session_number: int
    text: str
    mentioned_entities: list[MentionedEntity]
    written_by: list[Writer]


class EntityWithJournal(Entity):
    """An entity of a campaign's, with what is written about it.

    ``journal`` has its entries in the order of their sessions, the latest
    last; at most one for a session, and none when nobody wrote about it.
    """

    journal: list[Entry]


Moment = Annotated[datetime, PlainSerializer(moment_text, when_used="json")]
"""A moment, in UTC and to the millisecond: ``2026-12-23T20:14:07.312Z``."""


class Session(BaseModel):
    """A session of a campaign's. The sessions come in their order, the latest last.

    ``number`` is its place in that order, counted from the campaign's
    ``first_session_number``. ``title`` is null for one without a title.
    ``asks_from`` is the moment from which a new entry asks whether it still
    goes into this session, that moment included; null on every session but
    the latest.
    """

    id: UUID
    number: int
    date: date
    title: str | None
    asks_from: Moment | None


class AnswerWithSession(Answer[EntityWithJournal]):
    """What a write of text answers: the entity as it now is, and where the text went.

    ``session`` is the one whose entry the text is in. ``session_started`` says
    whether the request started it, also when it is answered again; false for
    a session it named, or that someone else had started already.
    """

    session: Session
    session_started: bool


class AnswerToNewEntity(Answer[EntityWithJournal]):
    """What adding an entity answers: the entity as it now is, and where its first entry went.

    ``session`` is the one of the first entry the request had, null when it
    had none. ``session_started`` says whether the request started it, also
    when it is answered again; false without a first entry, and for a session
    it named or that someone else had started already.
    """

    session: Session | None
    session_started: bool


class CampaignValue(BaseModel):
    """What was recorded of a campaign."""

    name: str
    archived: bool
    first_session_number: int


class ListValue(BaseModel):
    """What was recorded of a list."""

    name: str
    place: int
    has_checkbox: bool
    has_nesting: bool
    archived: bool


class MemberValue(BaseModel):
    """What was recorded of a member.

    ``user_id`` is null for one without a user, and ``waits_for`` for one who
    waited for no ``preferred_username``.
    """

    name: str
    user_id: UUID | None
    waits_for: str | None
    archived: bool


class EntityValue(BaseModel):
    """What was recorded of an entity; ``parent_id`` is null for one without a parent."""

    list_id: UUID
    title: str
    summary: str
    parent_id: UUID | None
    deleted: bool


class SessionValue(BaseModel):
    """What was recorded of a session; ``title`` is null for one without a title.

    ``place`` is its place among the campaign's sessions of the same date.
    """

    date: date
    title: str | None
    place: int


class EntryValue(BaseModel):
    """What was recorded of an entry.

    ``entity_id`` is null for one in the campaign's own journal.
    """

    entity_id: UUID | None
    session_id: UUID
    text: str


class Touched[Kind: str, Value](BaseModel):
    """A thing that a change touched, as the change left it.

    ``changed`` names the members of ``value`` that differ from the version
    before, all of them for a new thing. For a thing that had been removed it
    names those that differ from what it had, so it can be empty. A thing that
    was ``removed`` has the value it had before.
    """

    kind: Kind
    id: UUID
    removed: bool
    changed: list[str]
    value: Value


class TouchedCampaign(Touched[Literal["campaign"], CampaignValue]):
    """A campaign that a change touched."""


class TouchedList(Touched[Literal["list"], ListValue]):
    """A list that a change touched."""


class TouchedMember(Touched[Literal["member"], MemberValue]):
    """A member that a change touched."""


class TouchedEntity(Touched[Literal["entity"], EntityValue]):
    """An entity that a change touched."""


class TouchedSession(Touched[Literal["session"], SessionValue]):
    """A session that a change touched."""


class TouchedEntry(Touched[Literal["entry"], EntryValue]):
    """An entry that a change touched."""


Thing = Annotated[
    TouchedCampaign | TouchedList | TouchedMember | TouchedEntity | TouchedSession | TouchedEntry,
    Field(discriminator="kind"),
]
"""Any thing a change can touch: the one place that says what the history shows of each kind.

A value has what the versions table of its kind records and nothing worked
out, which a later change would make untrue.
"""


class MadeBy(BaseModel):
    """The user who made a change.

    ``name`` is what the member they had in the campaign just before the change
    is called now, null when they had none there. It is the one part of a change
    that can differ later.
    """

    user_id: UUID
    name: str | None


class Change(BaseModel):
    """A change, with every thing it touched. A client passes over a kind it does not know.

    ``position`` is the change's own place in the history. ``made_by`` is null
    when the notebook itself made the change.
    """

    position: str
    moment: Moment
    made_by: MadeBy | None
    things: list[Thing]


Position = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,100}$")]
"""A position as a client hands it back. What is in it is the server's business, so
nothing more is asked of it here: a text of this form that is no position of this
server's is an unknown position, and no mistake in the request."""

Title = Annotated[str, Field(pattern=r"\S")]
"""An entity's title as a user gives it: not blank, and otherwise anything."""

MemberName = Annotated[str, Field(pattern=r"\S")]
"""A member's name as a user gives it: not blank, and otherwise anything, as a title."""

CampaignName = Annotated[str, Field(pattern=r"\S")]
"""A campaign's name as a user gives it: not blank, and otherwise anything, as a title."""


def _not_blank(name: str) -> str:
    """Refuse a name of only the control characters U+001C to U+001F.

    The pattern lets those through, and names are compared without them.
    """
    if not name.strip():
        message = "a blank name"
        raise ValueError(message)
    return name


ListName = Annotated[str, Field(pattern=r"\S"), AfterValidator(_not_blank)]
"""A list's name as a user gives it: not blank, and otherwise anything."""

HIGHEST_FIRST_SESSION_NUMBER: Final = 1_000_000
"""What a user can number a campaign's first session with at most.

More than any group needs, and so low that the number of no later session can
come near 2**53, above which a client in JavaScript reads another number than
was sent. SQLite holds none of 2**63 or more.
"""


def _written_as_a_number(value: object) -> object:
    """Refuse what Pydantic would take for a number without its being one in JSON.

    Not with ``strict``, which also refuses 7.0: JSON Schema counts that as an integer.
    """
    if isinstance(value, bool | str):
        message = "not a number"
        raise ValueError(message)  # noqa: TRY004 - Pydantic catches no TypeError
    return value


FirstSessionNumber = Annotated[
    int, Field(ge=0, le=HIGHEST_FIRST_SESSION_NUMBER), BeforeValidator(_written_as_a_number)
]
"""The number of a campaign's first session as a user gives it: 0 or more."""

ListPlace = Annotated[int, Field(ge=1), BeforeValidator(_written_as_a_number)]
"""A list's place among those in use as a user gives it, from 1 to as many as there then are."""


PreferredUsername = Annotated[str, Field(pattern=r"\S"), AfterValidator(_not_blank)]
"""A ``preferred_username`` as a user types it, to find someone or to wait for them: not blank."""

Summary = Annotated[str, Field(pattern=r"^[^\r\n]*$")]
"""An entity's summary as a user gives it: one line, or empty for none."""

EntryText = Annotated[str, Field(pattern=r"\S")]
"""Text for an entry as a user gives it: not blank, and otherwise anything.

The pattern lets through a text of only the control characters U+001C to
U+001F, which ``BlankTextError`` then refuses.
"""

_CALENDAR_DATE: Final = re.compile(r"\d{4}-\d{2}-\d{2}", re.ASCII)


def _written_as_a_date(value: object) -> object:
    """Let only a text such as ``2026-12-23`` through to Pydantic, which reads the date.

    Pydantic also takes a number, as the seconds since 1970, and a moment at
    midnight, which are mistakes here and no dates.
    """
    if not isinstance(value, str) or not _CALENDAR_DATE.fullmatch(value):
        message = "not a date such as 2026-12-23"
        raise ValueError(message)
    return value


CalendarDate = Annotated[date, BeforeValidator(_written_as_a_date)]
"""A date as a client sends it: ``2026-12-23``, and nothing else that could stand for one."""


class RequestBody(BaseModel, extra="forbid"):
    """What every request's body is made from: one that refuses a field it does not know."""


class Addition(RequestBody):
    """A request that adds something, once however often it arrives."""

    request_id: UUID = Field(
        description="A random UUID the client makes for what it has not saved yet, "
        "and keeps with it, also when that is edited, until a save is confirmed"
    )


class Correction(RequestBody):
    """A request that changes something that exists, with only the fields it changes."""

    based_on: Position = Field(
        description="The position of the read the user started from, as it was given; "
        "a field that was changed after it is not overwritten"
    )


class EntityToCorrect(Correction):
    """What to correct about an entity. A field left out stays as it is.

    ``parent_id`` puts it below that entity, one of its own list that is neither
    the entity itself nor below it, and null takes it out from below its parent.
    No other field can be null. ``list_id`` moves it with everything below it,
    and ``parent_id`` does not go together with that: a moved entity has no
    parent in its new list.
    """

    # As the check below has it.
    model_config = ConfigDict(json_schema_extra={"not": {"required": ["list_id", "parent_id"]}})

    # The defaults are never read: only what was sent is corrected.
    title: Title = Field(default="", json_schema_extra=_without_default)
    summary: Summary = Field(default="", json_schema_extra=_without_default)
    list_id: UUID = Field(
        default=UUID(int=0),
        description="One of the campaign's lists, which the entity moves to",
        json_schema_extra=_without_default,
    )
    parent_id: UUID | None = Field(
        default=None,
        description="The entity to put this one below, or null for none",
        json_schema_extra=_without_default,
    )

    @model_validator(mode="after")
    def _has_no_parent_when_moved(self) -> Self:
        """Refuse a correction that names a list and a parent."""
        if {"list_id", "parent_id"} <= self.model_fields_set:
            message = "both list_id and parent_id"
            raise ValueError(message)
        return self


class MemberToCorrect(Correction):
    """What to correct about a member: at least one of the fields beside ``based_on``.

    ``user_id`` links the member to that user, who is part of the campaign as
    long as the member is not archived, and null unlinks the user they have,
    who is out of it from their next request on. ``waits_for`` links them to
    the user with that ``preferred_username``, or has them wait for it when
    nobody has it yet, and null has them wait for nobody. At most one of these
    two is not null. ``name`` and ``archived`` cannot be null.
    ``archived`` true puts the member's user, if they have one, out of the
    campaign from their next request on, and false brings the member back.
    """

    # Something beside based_on. With an anyOf the client's generated type is ``unknown``.
    model_config = ConfigDict(
        json_schema_extra={
            "minProperties": 2,
            "not": {
                "required": ["user_id", "waits_for"],
                "properties": {"user_id": {"type": "string"}, "waits_for": {"type": "string"}},
            },
        }
    )

    # The defaults are never read: only what was sent is corrected.
    name: MemberName = Field(default="", json_schema_extra=_without_default)
    user_id: UUID | None = Field(
        default=None,
        description="The notebook's own identifier of the user, or null for none",
        json_schema_extra=_without_default,
    )
    waits_for: PreferredUsername | None = Field(
        default=None,
        description="The claim preferred_username of the user, who need not have logged in "
        "yet, or null for none. Capitals and the spaces around it make no difference",
        json_schema_extra=_without_default,
    )
    # Strict, since Pydantic would also take a text or a number for one.
    archived: bool = Field(default=False, strict=True, json_schema_extra=_without_default)

    @model_validator(mode="after")
    def _has_something_to_correct(self) -> Self:
        """Refuse a correction that names no field."""
        if self.model_fields_set <= {"based_on"}:
            message = "none of name, user_id, waits_for and archived"
            raise ValueError(message)
        return self

    @model_validator(mode="after")
    def _has_at_most_one_user(self) -> Self:
        """Refuse a correction that names a user in two ways."""
        if self.user_id is not None and self.waits_for is not None:
            message = "both user_id and waits_for"
            raise ValueError(message)
        return self


class CampaignToCorrect(Correction):
    """What to correct about a campaign: at least one of the fields beside ``based_on``.

    ``first_session_number`` is the number of the campaign's first session,
    from which every other session's number is counted. ``archived`` true has
    every later change in the campaign refused, and false, with no other field
    beside it, brings the campaign back. None of the three can be null.
    """

    # Something beside based_on, as for a member.
    model_config = ConfigDict(json_schema_extra={"minProperties": 2})

    # The defaults are never read: only what was sent is corrected.
    name: CampaignName = Field(default="", json_schema_extra=_without_default)
    first_session_number: FirstSessionNumber = Field(default=0, json_schema_extra=_without_default)
    # Strict, as a member's.
    archived: bool = Field(default=False, strict=True, json_schema_extra=_without_default)

    @model_validator(mode="after")
    def _has_something_to_correct(self) -> Self:
        """Refuse a correction that names no field."""
        if self.model_fields_set <= {"based_on"}:
            message = "none of name, first_session_number and archived"
            raise ValueError(message)
        return self


class ListToCorrect(Correction):
    """What to correct about a list: at least one of the fields beside ``based_on``.

    No other list in use has the same ``name``, whatever its capitals and the
    spaces around it; an archived list can have any. ``place`` is one of those
    of the lists in use, from 1 to as many as there are with this one, and the
    lists between move along; an archived list cannot be given another than it
    has.
    Neither ``has_checkbox`` nor ``has_nesting`` changes anything about the
    entities in the list.
    ``archived`` true puts the list after those in use, so it goes without a
    ``place``, and false brings it back, at ``place`` or else last of those in
    use. None of the five can be null.
    """

    # Something beside based_on, as for a member.
    model_config = ConfigDict(
        json_schema_extra={
            "minProperties": 2,
            "not": {
                "required": ["archived", "place"],
                "properties": {"archived": {"const": True}},
            },
        }
    )

    # The defaults are never read: only what was sent is corrected.
    name: ListName = Field(default="", json_schema_extra=_without_default)
    place: ListPlace = Field(default=1, json_schema_extra=_without_default)
    # Strict, as whether a member is archived.
    has_checkbox: bool = Field(default=False, strict=True, json_schema_extra=_without_default)
    has_nesting: bool = Field(default=False, strict=True, json_schema_extra=_without_default)
    archived: bool = Field(default=False, strict=True, json_schema_extra=_without_default)

    @model_validator(mode="after")
    def _has_something_to_correct(self) -> Self:
        """Refuse a correction that names no field."""
        if self.model_fields_set <= {"based_on"}:
            message = "none of name, place, has_checkbox, has_nesting and archived"
            raise ValueError(message)
        return self

    @model_validator(mode="after")
    def _has_no_place_when_archived(self) -> Self:
        """Refuse a correction that archives the list and gives it a place."""
        if self.archived and "place" in self.model_fields_set:
            message = "a place for a list to archive"
            raise ValueError(message)
        return self


class SessionToStart(RequestBody):
    """A start of the session that follows another. The server decides which session it means."""

    follows: UUID | None = Field(
        description="The latest session the client knows; null when it knows of none"
    )
    date: CalendarDate = Field(description="The date on the phone that starts it, not a UTC date")


class EntityToMention(RequestBody):
    """An entity that is not there yet, to add with the text that mentions it.

    The text has ``@[new:<key>]`` for it, once or more. ``title`` holds more than
    spaces. It gets no summary.
    """

    key: str = Field(
        pattern=f"^{KEY}$",
        description="What the text calls it: any value that no other in new_entities has. "
        "It is not kept",
    )
    list_id: UUID
    title: Title


class TextWithMentions(RequestBody):
    """A text for an entry, with the entities to add that it mentions."""

    text: str
    new_entities: list[EntityToMention] = Field(
        default=[],
        description="The entities to add that the text mentions as @[new:<key>], each once and "
        "no other: saved together with the text or not at all. In the saved text each is "
        "mentioned by its id",
        json_schema_extra=_without_default,
    )

    @model_validator(mode="after")
    def _has_each_new_entity_it_mentions(self) -> Self:
        """Refuse a new entity without a mention, a mention without one, or one key for two."""
        if sorted(each.key for each in self.new_entities) != sorted(new_mentioned_in(self.text)):
            message = "not one of new_entities for each new entity that the text mentions"
            raise ValueError(message)
        return self


class EntryToCorrect(Correction, TextWithMentions):
    """What an entry says from now on.

    ``text`` is the whole text and not a part of it. With nothing in it but
    spaces and line breaks it empties the entry. It mentions entities as in
    ``TextToAdd``. A correction that adds entities has a ``request_id`` beside
    ``new_entities``; any other has neither.
    """

    model_config = ConfigDict(
        json_schema_extra={
            "dependentRequired": {"new_entities": ["request_id"], "request_id": ["new_entities"]}
        }
    )

    # The default is never read: only one that was sent is.
    request_id: UUID = Field(
        default=UUID(int=0),
        description="As in TextToAdd, for a correction with new_entities only",
        json_schema_extra=_without_default,
    )
    new_entities: list[EntityToMention] = Field(
        default=[],
        min_length=1,
        description="As in TextToAdd, but left out when there are none",
        json_schema_extra=_without_default,
    )

    @model_validator(mode="after")
    def _has_both_or_neither(self) -> Self:
        """Refuse new entities without what tells a repeat, and that without new entities."""
        if len(self.model_fields_set & {"request_id", "new_entities"}) == 1:
            message = "one of request_id and new_entities without the other"
            raise ValueError(message)
        return self


class TextForSession(TextWithMentions):
    """Text for a session's entry, with either the session or a start of it."""

    model_config = ConfigDict(
        json_schema_extra={"oneOf": [{"required": ["session_id"]}, {"required": ["start"]}]}
    )

    # The defaults are never read: only the one of the two that was sent is.
    session_id: UUID = Field(
        default=UUID(int=0),
        description="One of the campaign's sessions, whose entry it goes in",
        json_schema_extra=_without_default,
    )
    start: SessionToStart = Field(
        default=SessionToStart.model_construct(follows=None, date=date.min),
        description="In place of session_id: a start of the session whose entry it goes in, "
        "saved together with the text or not at all",
        json_schema_extra=_without_default,
    )
    text: EntryText

    @model_validator(mode="after")
    def _has_one_of_the_two(self) -> Self:
        """Refuse a text that says neither or both."""
        if len(self.model_fields_set & {"session_id", "start"}) != 1:
            message = "not exactly one of session_id and start"
            raise ValueError(message)
        return self


class TextToAdd(Addition, TextForSession):
    """Text to add to an entity's entry for a session. It goes after what is there.

    It has either ``session_id`` or ``start``, never both. ``text`` holds more
    than spaces and line breaks. In it ``@[e:<id>]`` mentions an entity, which
    has to be in the campaign; the ``id`` is as the API writes it, in lower case.
    ``@[new:<key>]`` mentions one of ``new_entities``.
    """


class MemberToAdd(Addition):
    """A member to add to the campaign's roster, with their user or without one.

    ``name`` holds more than spaces. Another member may have the same name.
    At most one of ``user_id`` and ``waits_for`` says who their user is.
    """

    model_config = ConfigDict(json_schema_extra={"not": {"required": ["user_id", "waits_for"]}})

    name: MemberName
    # The default is never read: only a user that was sent is.
    user_id: UUID = Field(
        default=UUID(int=0),
        description="The notebook's own identifier of the user to link them to, who is then "
        "part of the campaign. Left out for a member without a user",
        json_schema_extra=_without_default,
    )
    waits_for: PreferredUsername = Field(
        default="",
        description="In place of user_id, the claim preferred_username of that user. When "
        "nobody has it yet, the member waits for it. Capitals and the spaces around it make "
        "no difference",
        json_schema_extra=_without_default,
    )

    @model_validator(mode="after")
    def _has_at_most_one_user(self) -> Self:
        """Refuse a member whose user is named in two ways."""
        if {"user_id", "waits_for"} <= self.model_fields_set:
            message = "both user_id and waits_for"
            raise ValueError(message)
        return self


class FirstMember(RequestBody):
    """The first member of a campaign to make, with who their user is.

    ``name`` holds more than spaces. Exactly one of ``user_id`` and
    ``waits_for`` is there, so that somebody can get into the campaign.
    """

    # The name and one of the other two. With a oneOf the client's generated type is ``unknown``.
    model_config = ConfigDict(json_schema_extra={"minProperties": 2, "maxProperties": 2})

    name: MemberName
    # The defaults are never read: only what was sent is.
    user_id: UUID = Field(
        default=UUID(int=0),
        description="The notebook's own identifier of the user to link them to, who is then "
        "part of the campaign",
        json_schema_extra=_without_default,
    )
    waits_for: PreferredUsername = Field(
        default="",
        description="In place of user_id, the claim preferred_username of that user. When "
        "nobody has it yet, the member waits for it. Capitals and the spaces around it make "
        "no difference",
        json_schema_extra=_without_default,
    )

    @model_validator(mode="after")
    def _has_exactly_one_user(self) -> Self:
        """Refuse a member whose user is named in two ways, or in none."""
        if len({"user_id", "waits_for"} & self.model_fields_set) != 1:
            message = "not exactly one of user_id and waits_for"
            raise ValueError(message)
        return self


class CampaignToMake(Addition):
    """A campaign to make, with its first member.

    ``name`` holds more than spaces. Another campaign may have the same name.
    """

    name: CampaignName
    first_member: FirstMember


class ListToAdd(Addition):
    """A list to add to the campaign's, after those in use.

    ``name`` holds more than spaces. No other list in use has the same name,
    whatever its capitals and the spaces around it. With ``has_checkbox`` its
    entities can be done.
    """

    name: ListName
    # Strict, as whether a member is archived.
    has_checkbox: bool = Field(strict=True)
    # May be left out, as by a client from before there was nesting.
    has_nesting: bool = Field(
        default=False,
        strict=True,
        description="Whether a client shows which of its entities is below which. Left out, "
        "it does not",
        json_schema_extra=_without_default,
    )


class EntityToAdd(Addition):
    """An entity to add to a list of the campaign's, with a first entry or without one.

    ``title`` holds more than spaces. ``summary`` is one line, or empty for none.
    """

    list_id: UUID
    title: Title
    summary: Summary
    # The default is never read: only a first entry that was sent is.
    first_entry: TextForSession = Field(
        default=TextForSession.model_construct(text=""),
        description="What is written about it at once, for one session: saved together with "
        "the entity or not at all. Left out when there is none",
        json_schema_extra=_without_default,
    )


class Problem(BaseModel):
    """What every error under /api answers (RFC 9457).

    Each kind of problem is a subclass that fixes its ``type``, the member a
    client decides by. ``title`` and ``detail`` are for whoever builds a
    client; neither repeats what was sent.
    """

    type: str
    title: str
    status: int
    detail: str | SkipJsonSchema[None] = Field(default=None, json_schema_extra=_without_default)


class PlainProblem(Problem):
    """An error that says no more than its status."""

    type: Literal["about:blank"]


class NotLoggedIn(Problem):
    """A request without a live login session."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-logged-in"
    ]


class ForgedRequest(Problem):
    """A request that may change something and did not come from the notebook's page."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#forged-request"
    ]


class NotAnAdmin(Problem):
    """A request for what only an admin may do, from a user who is not one."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-an-admin"
    ]


class RequestIdReused[Data](Problem):
    """A write whose ``request_id`` the user sent before with another request, which was saved.

    ``data`` is what that one added or wrote about, as it is now, and
    ``position`` up to which change that is true. It is null when that is of
    another kind than this request adds or writes about, or in a campaign the
    user is not part of.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#request-id-reused"
    ]
    position: str
    data: Data | None


class RefusedEntityFields(BaseModel):
    """The fields of an entity that a correction was refused for, each as it is now.

    A field that is left out was not refused. A ``parent_id`` of null says that
    the entity is below none now. A move can be refused for it as well, since it
    takes the entity out from below its parent.
    """

    title: str = Field(default="", json_schema_extra=_without_default)
    summary: str = Field(default="", json_schema_extra=_without_default)
    list_id: UUID = Field(default=UUID(int=0), json_schema_extra=_without_default)
    parent_id: UUID | None = Field(default=None, json_schema_extra=_without_default)


class RefusedMemberFields(BaseModel):
    """The fields of a member that a correction was refused for, each as it is now.

    A field that is left out was not refused.
    """

    name: str = Field(default="", json_schema_extra=_without_default)
    user_id: UUID | None = Field(default=None, json_schema_extra=_without_default)
    waits_for: str | None = Field(default=None, json_schema_extra=_without_default)
    archived: bool = Field(default=False, json_schema_extra=_without_default)


class RefusedCampaignFields(BaseModel):
    """The fields of a campaign that a correction was refused for, each as it is now.

    A field that is left out was not refused.
    """

    name: str = Field(default="", json_schema_extra=_without_default)
    first_session_number: int = Field(default=0, json_schema_extra=_without_default)
    archived: bool = Field(default=False, json_schema_extra=_without_default)


class RefusedListFields(BaseModel):
    """The fields of a list that a correction was refused for, each as it is now.

    A field that is left out was not refused.
    """

    name: str = Field(default="", json_schema_extra=_without_default)
    place: int = Field(default=0, json_schema_extra=_without_default)
    has_checkbox: bool = Field(default=False, json_schema_extra=_without_default)
    has_nesting: bool = Field(default=False, json_schema_extra=_without_default)
    archived: bool = Field(default=False, json_schema_extra=_without_default)


class RefusedEntryFields(BaseModel):
    """The text of an entry that a correction was refused for, as it is now.

    It is empty when the entry was emptied. ``mentioned_entities`` belongs to
    it as in ``Entry``.
    """

    text: str
    mentioned_entities: list[MentionedEntity]


class ChangedSince[Fields](Problem):
    """A correction of a field that someone changed after the user read it.

    Nothing of the correction is saved. ``data`` has each refused field as it
    is now, and ``position`` up to which change that is true: what the user
    then chooses is based on it.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#changed-since"
    ]
    position: str
    data: Fields


class NoSuchUser(Problem):
    """A link of a member to a user the notebook does not have. Nothing is saved."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#no-such-user"
    ]


class UserHasAMember(Problem):
    """A link of a member to a user who has one in the campaign. Nothing is saved.

    ``data`` is the member the user has, archived or not, and ``position`` up
    to which change that is true.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#user-has-a-member"
    ]
    position: str
    data: Member


class MemberIsLinked(Problem):
    """A link or a wait of a member who is linked to another user, to unlink first.

    Nothing is saved.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#member-is-linked"
    ]


class UsernameWaitedFor(Problem):
    """A wait for a name that another member of the campaign waits for. Nothing is saved.

    ``data`` is the member who waits, archived or not, and ``position`` up to
    which change that is true.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#username-waited-for"
    ]
    position: str
    data: Member


class CampaignArchived(Problem):
    """A change in an archived campaign, other than bringing it back. Nothing is saved."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#campaign-archived"
    ]


class ListNameTaken(Problem):
    """A name for a list that another list in use in the campaign has. Nothing is saved.

    ``data`` is the list that has it, and ``position`` up to which change that
    is true. Its name can differ from the one sent in capitals and in the
    spaces around it.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-name-taken"
    ]
    position: str
    data: List


class ListArchived(Problem):
    """An entity to add to an archived list or to move into one. Nothing is saved.

    ``data`` is that list, and ``position`` up to which change that is true. Of
    several such lists in one request it is the first that the server came to.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-archived"
    ]
    position: str
    data: List


class LastListInUse(Problem):
    """Archiving the one list in use, of which a campaign keeps at least one. Nothing is saved."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#last-list-in-use"
    ]


class NotPossible(Problem):
    """What a rule of the notebook does not allow. Nothing is saved.

    ``rule`` names the rule. ``parent-in-another-list``: a parent is in the
    same list as the entity. ``parent-in-a-cycle``: no entity is below itself.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-possible"
    ]
    rule: Literal["parent-in-another-list", "parent-in-a-cycle"]


class SavedAndRemoved(Problem):
    """A text that was saved before, in an entry that someone emptied since.

    It did arrive, so there is nothing to send again.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#saved-and-removed"
    ]


class SessionMovedOn(Problem):
    """A start after which the campaign has moved on, so nothing is started or saved.

    Several sessions were started since the one in ``follows``, or in all when
    that is null, or the campaign does not have that one. Or the start came
    with a text, and the one session started since is one about which a new
    entry asks (``asks_from``).
    ``data`` is the campaign's latest session, null when it has none, and
    ``position`` up to which change that is true.
    """

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#session-moved-on"
    ]
    position: str
    data: Session | None


class PositionUnknown(Problem):
    """A read of the history from a position the server does not know, or no longer."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#position-unknown"
    ]


class Mistake(BaseModel):
    """One thing in a request that does not fit the API's description.

    ``place`` leads to it: the part of the request (``body``, ``query``,
    ``path``, ``header`` or ``cookie``), then names and positions inside it.
    ``kind`` is Pydantic's name for what is wrong, such as ``missing``.
    """

    place: list[str | int]
    kind: str


class InvalidRequest(Problem):
    """A request that does not fit the API's description, and each mistake in it."""

    type: Literal[
        "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request"
    ]
    errors: list[Mistake]
