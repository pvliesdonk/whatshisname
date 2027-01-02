// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The only way the client's own code reaches the server. The types come from
// generated/schema.ts, which is generated from the server's API description
// (`make api-client`), so a call that no longer matches the server fails the
// type check. This module stays free of Svelte and browser-only APIs, so that
// a native shell could use it (design section 12). How openapi-fetch answers:
// docs/design/reference/openapi-typescript-client.md.

import createClient from 'openapi-fetch';
import type { components, paths } from '#lib/api/generated/schema.ts';
import { asSent } from '#lib/new-mentions.ts';

export type VersionInfo = components['schemas']['VersionInfo'];
export type User = components['schemas']['User'];
export type Campaign = components['schemas']['Campaign'];
/** A campaign as the answer to its correction has it: with null for its numbers to an admin who is not part of it. */
export type CorrectedCampaign = components['schemas']['CorrectedCampaign'];
/** What an admin sees of any campaign: its name, whether it is archived, how many members it has in use, and how many of those have a user. */
export type CampaignForAdmin = components['schemas']['CampaignForAdmin'];
export type List = components['schemas']['List'];
export type Entity = components['schemas']['Entity'];
export type EntityWithJournal = components['schemas']['EntityWithJournal'];
export type Entry = components['schemas']['Entry'];
export type Member = components['schemas']['Member'];
/** A user whom a member can be linked to, with the member they are in the campaign already, if any. */
export type UserToLink = components['schemas']['UserToLink'];
/** A user of the notebook as an admin sees them: by the names that the login service gave at their last login. */
export type UserWithName = components['schemas']['UserWithName'];
export type Session = components['schemas']['Session'];
export type SessionToStart = components['schemas']['SessionToStart'];
/** What a write of text answers: the entity with its journal, and which session the text went into. */
export type AddedText = components['schemas']['AnswerWithSession'];
/** What adding an entity answers: the entity with its journal, and which session its first entry went into, null without one. */
export type AddedEntity = components['schemas']['AnswerToNewEntity'];

/** Which session a text is for: one there is, or a start of it. The generated type does not hold that it is exactly one. */
export type SessionOfText = { readonly session_id: string } | { readonly start: SessionToStart };
/** The entities a text mentions that the server adds with it, as a request names them. */
export type NewEntities = NonNullable<components['schemas']['TextToAdd']['new_entities']>;
/**
 * Text to add to an entity's entry for a session. Entities to add with it are mentioned in it
 * as the browser writes them (`new-mentions.ts`), as in a first entry; the request names them apart.
 */
export type TextToAdd = Pick<components['schemas']['TextToAdd'], 'request_id' | 'text'> &
	SessionOfText;
/** An entity to add, and the first entry about it, left out when there is none. */
export type EntityToAdd = Omit<components['schemas']['EntityToAdd'], 'first_entry'> & {
	readonly first_entry?: { readonly text: string } & SessionOfText;
};
/** A member to add to a campaign, by the name the campaign has for them, with the id of their user, in its place the username that they are to wait for, or neither. */
export type MemberToAdd = Readonly<
	Pick<components['schemas']['MemberToAdd'], 'request_id' | 'name' | 'user_id' | 'waits_for'>
>;
/** A campaign to make: its name, and its first member by name, with the id of their user or in its place the username that they are to wait for, never both or neither. */
export type CampaignToMake = Readonly<components['schemas']['CampaignToMake']>;
/** A list to add to a campaign: its name, and whether its entities have a checkbox. */
export type ListToAdd = Readonly<
	Pick<components['schemas']['ListToAdd'], 'request_id' | 'name' | 'has_checkbox'>
>;
/** What can be corrected of a list in its sheet: its name, and whether its entities have a checkbox. */
export type ListFields = Readonly<
	Pick<components['schemas']['RefusedListFields'], 'name' | 'has_checkbox'>
>;
/** The fields to correct of a list, and the position of the read that the user started from. */
export type ListToCorrect = Readonly<
	Pick<components['schemas']['ListToCorrect'], 'based_on' | 'name' | 'has_checkbox'>
>;
/** The place that a list is to have, counted from 1 among the lists in use, and the position of the read in which the user saw where it was. */
export type ListToMove = Readonly<
	Required<Pick<components['schemas']['ListToCorrect'], 'based_on' | 'place'>>
>;
/** Whether a list is to be archived or in use, and the position of the read in which the user saw that it was not. */
export type ListToArchive = Readonly<
	Required<Pick<components['schemas']['ListToCorrect'], 'based_on' | 'archived'>>
>;
/** What can be corrected of a campaign beside whether it is archived: its name, and the number of its first session. */
export type CampaignFields = Readonly<
	Pick<components['schemas']['RefusedCampaignFields'], 'name' | 'first_session_number'>
>;
/** The fields to correct of a campaign, and the position of the read that the user started from. */
export type CampaignToCorrect = Readonly<
	Pick<components['schemas']['CampaignToCorrect'], 'based_on' | 'name' | 'first_session_number'>
>;
/** Whether a campaign is to be archived or in use, and the position of the read in which the user saw that it was not. */
export interface CampaignToArchive {
	readonly based_on: string;
	readonly archived: boolean;
}
/** What can be corrected of a member: their name, and whether they are archived. */
export type MemberFields = Readonly<
	Pick<components['schemas']['RefusedMemberFields'], 'name' | 'archived'>
>;
/** The fields to correct of a member, and the position of the read that the user started from. */
export type MemberToCorrect = Readonly<
	Pick<components['schemas']['MemberToCorrect'], 'based_on' | 'name' | 'archived'>
>;
/** Which user a member is linked to, by their id, or else the username they wait for; both null for neither. */
export type LinkedTo = Readonly<Pick<Member, 'user_id' | 'waits_for'>>;
/** The user to link to a member, by their id, and the position of the read in which the member had none. */
export interface LinkToMake {
	readonly based_on: string;
	readonly user_id: string;
}
/** The username that a member is to wait for, and the position of the read in which the member had no user and waited for nobody. */
export interface WaitToMake {
	readonly based_on: string;
	readonly waits_for: string;
}
/** What can be corrected of an entity: only the fields that a correction is about. */
export type EntityFields = Readonly<components['schemas']['RefusedEntityFields']>;
/** The fields to correct, and the position of the read that the user started from. */
export type EntityToCorrect = Readonly<components['schemas']['EntityToCorrect']>;

/**
 * What an entry has now, when its correction is refused: its whole text, an empty one for an
 * entry that is removed, and the entities which that text mentions.
 */
export type EntryFields = Readonly<components['schemas']['RefusedEntryFields']>;
/**
 * The whole text an entry is to have, and the position of the read that the user started from.
 * Entities to add with it are mentioned in it as in a `TextToAdd`; the `request_id` goes along
 * only then, and has to be there then.
 */
export type EntryToCorrect = Readonly<
	Omit<components['schemas']['EntryToCorrect'], 'new_entities'>
>;

/**
 * What a read of the campaign's data gives. `position` says up to which change
 * the data is true: a text to keep beside it and hand back, not to read
 * (docs/design/api.md).
 */
export interface Read<T> {
	readonly position: string;
	readonly data: T;
}

/**
 * Why there is no usable answer: the login has ended (the server answered
 * with its not-logged-in problem, which it does for a missing or ended login
 * and never redirects), an error status came back for any other reason (a 401
 * from something in front of the server is one), the request never reached it,
 * or a success came back empty or not as JSON (the client's own fallback
 * page, say, when /api is not passed on). The shape of a JSON answer is not
 * checked here; the contract check keeps the types and the server in step.
 *
 * A call that may change something in a campaign can also be refused since that is
 * archived. It then saved nothing, which says nothing of an earlier one: the same request
 * again is refused also when the first did arrive (docs/design/errors.md, campaign-archived).
 */
export type Failure =
	| { reason: 'login-ended' }
	| { reason: 'campaign-archived' }
	| { reason: 'status'; status: number }
	| { reason: 'unreachable' }
	| { reason: 'unreadable' };

/** What the server answered, or why it gave no usable answer: `F`, any failure unless a call names more. */
export type Answer<T, F = Failure> = { ok: true; value: T } | ({ ok: false } & F);

/**
 * Why the campaigns of the whole notebook were not given: a failure any call can have, or the user
 * is not an admin, or not any more (docs/design/errors.md, not-an-admin).
 */
export type ReadEveryCampaignFailure = Failure | { reason: 'not-an-admin' };

/** Why the users of the whole notebook were not given: as for its campaigns. */
export type ReadEveryUserFailure = ReadEveryCampaignFailure;

/**
 * Why no session was started: a failure any call can have, or nobody can tell
 * which session the start means, with the campaign's latest one, null when it has
 * none (docs/design/errors.md, session-moved-on).
 */
export type StartSessionFailure = Failure | { reason: 'session-moved-on'; latest: Session | null };

/**
 * Why an entity was not added: a failure any call can have, the campaign does not
 * have the list, the session of the first entry or an entity that this entry mentions
 * (any more), an earlier request with this `request_id` and other content was saved
 * after all, about the entity `saved`, or in a campaign that the user is not part of,
 * which is all that is said of it, or nobody can tell which session the first entry's
 * start means, or a new entry asks about that one (docs/design/errors.md).
 */
export type AddEntityFailure =
	| StartSessionFailure
	| { reason: 'no-such-list' }
	| { reason: 'no-such-session' }
	| { reason: 'no-such-mention' }
	| { reason: 'saved-before'; saved: EntityWithJournal }
	| { reason: 'saved-elsewhere' };

/**
 * Why a text was not added to a journal: a failure any call can have, the campaign
 * does not have the entity, the session, an entity that the text mentions or the list
 * of one to add with it (any more), an earlier request with this `request_id` and
 * other content was saved after all, about the entity `saved`, this one was, into an
 * entry that was removed since, or nobody can tell which session its start means, or
 * a new entry asks about that one (docs/design/errors.md).
 */
export type AddTextFailure =
	| StartSessionFailure
	| { reason: 'no-such-entity' }
	| { reason: 'no-such-session' }
	| { reason: 'no-such-list' }
	| { reason: 'no-such-mention' }
	| { reason: 'saved-before'; saved: EntityWithJournal }
	| { reason: 'saved-and-removed' };

/**
 * Why an entity was not corrected: a failure any call can have, the campaign does not
 * have the entity (any more), or some of the fields were changed after `based_on`:
 * those are in `now`, as they were at `position`, and nothing of the correction is
 * saved (docs/design/errors.md, changed-since).
 */
export type CorrectEntityFailure =
	| Failure
	| { reason: 'no-such-entity' }
	| { reason: 'changed-since'; position: string; now: EntityFields };

/**
 * Why an entry was not corrected: as for an entity, but that the campaign does not have
 * the entry, an entity that the text mentions or the list of one to add with it. A removed
 * entry is one it has, and `now` has an empty text for it. Of a correction with entities to
 * add also that an earlier one with this `request_id` and other content was saved, in the
 * journal of `saved` as it was at `position`, or that this one was, and its entry removed since.
 */
export type CorrectEntryFailure =
	| Failure
	| { reason: 'no-such-entry' }
	| { reason: 'no-such-list' }
	| { reason: 'no-such-mention' }
	| { reason: 'saved-before'; position: string; saved: EntityWithJournal }
	| { reason: 'saved-and-removed' }
	| { reason: 'changed-since'; position: string; now: EntryFields };

/**
 * Why a campaign was not corrected: a failure any call can have, or some of the fields were
 * changed after `based_on`: those are in `now`, as they were at `position`, and nothing of the
 * correction is saved (docs/design/errors.md, changed-since).
 */
export type CorrectCampaignFailure =
	Failure | { reason: 'changed-since'; position: string; now: CampaignFields };

/**
 * Why a campaign was not made: a failure any call can have, the user is not an admin, or not any
 * more, the user of its first member is not there, or an earlier request with this `request_id` and
 * anything else in it was saved after all. It made `saved`, as it is now, or null for a campaign
 * that whoever asks is not part of, as when they made it for someone else: all campaigns have it
 * (docs/design/errors.md, not-an-admin, no-such-user and request-id-reused). After a refusal of the
 * user the `request_id` is still free.
 */
export type MakeCampaignFailure =
	| Failure
	| { reason: 'not-an-admin' }
	| { reason: 'no-such-user' }
	| { reason: 'saved-before'; saved: Campaign | null };

/**
 * Why a campaign was neither archived nor brought back: a failure any call can have, or the
 * opposite was done after `based_on` and it is as it was again, up to `position`
 * (docs/design/errors.md, changed-since).
 */
export type ArchiveCampaignFailure = Failure | { reason: 'changed-since'; position: string };

/**
 * Why a user cannot be linked to any member of the campaign: the notebook does not have them, or
 * they have a member there already, who is `member`, archived or not; or why nobody can wait for
 * a username there: another member does already, who is `member`, archived or not
 * (docs/design/errors.md, no-such-user, user-has-a-member and username-waited-for).
 */
export type UserRefusal =
	| { reason: 'no-such-user' }
	| { reason: 'user-has-a-member'; member: Member }
	| { reason: 'username-waited-for'; member: Member };

/**
 * Why a member was not added: a failure any call can have, their user cannot be linked or their
 * username not waited for, or an earlier request with this `request_id` and another name, user or
 * username, to the letter, was saved after all. It added
 * `saved`, as they are now, or something of a campaign that the user is not part of, which is all
 * that is said of it (docs/design/errors.md, request-id-reused). After a refusal of their user or username
 * the `request_id` is still free.
 */
export type AddMemberFailure =
	Failure | UserRefusal | { reason: 'saved-before'; saved: Member } | { reason: 'saved-elsewhere' };

/**
 * Why a list was not added: a failure any call can have, another list in use has the name, which is
 * `list`, or an earlier request with this `request_id` and another name or checkbox was saved after
 * all. It added `saved`, as it is now, or something of a campaign that the user is not part of,
 * which is all that is said of it (docs/design/errors.md, list-name-taken and request-id-reused).
 * After a refusal of the name the `request_id` is still free.
 */
export type AddListFailure =
	| Failure
	| { reason: 'list-name-taken'; list: List }
	| { reason: 'saved-before'; saved: List }
	| { reason: 'saved-elsewhere' };

/**
 * Why a list was not corrected: a failure any call can have, the campaign does not have the list,
 * another list in use has the name, which is `list`, or some of the fields were changed after
 * `based_on`: those are in `now`, as they were at `position`. Nothing of the correction is saved
 * after any refusal (docs/design/errors.md, list-name-taken and changed-since).
 */
export type CorrectListFailure =
	| Failure
	| { reason: 'no-such-list' }
	| { reason: 'list-name-taken'; list: List }
	| { reason: 'changed-since'; position: string; now: ListFields };

/**
 * Why a list was not moved: a failure any call can have, the campaign does not have the list, it
 * got another place since `based_on`, also when it is back by now, or no list in use can have the
 * place, or this one is archived (docs/design/api.md, Correcting a list). Nothing was moved after any refusal.
 */
export type MoveListFailure =
	Failure | { reason: 'no-such-list' } | { reason: 'changed-since' } | { reason: 'no-such-place' };

/**
 * Why a list was not archived or not brought back: as for another correction of it, or it is the one
 * list in use, which a campaign keeps. Only bringing it back is refused since another list in use has
 * its name. Nothing is changed after any refusal (docs/design/errors.md, last-list-in-use).
 */
export type ArchiveListFailure = CorrectListFailure | { reason: 'last-list-in-use' };

/**
 * A member who was added, as they are now, and whether an earlier try had added them already: then
 * someone can have changed them since.
 */
export interface AddedMember extends Read<Member> {
	readonly wasThere: boolean;
}

/**
 * Why a member was not corrected: a failure any call can have, the campaign does not have the
 * member, or some of the fields were changed after `based_on`: those are in `now`, as they were at
 * `position`, and nothing of the correction is saved (docs/design/errors.md, changed-since).
 */
export type CorrectMemberFailure =
	| Failure
	| { reason: 'no-such-member' }
	| { reason: 'changed-since'; position: string; now: MemberFields };

/**
 * Why a user was not linked to a member or not unlinked, or why a member was not made to wait for a
 * username or to stop that: a failure any call can have, the campaign does not have the member, the
 * user cannot be linked or the username not waited for, or the member is linked to someone else. When whom the member
 * is linked to or waits for was changed after `based_on`, `now` is what it was at `position`: both
 * null for a member who was linked and unlinked again, or of whom the server cannot tell what was
 * changed (docs/design/errors.md, changed-since). Unlinking and taking a username away are not
 * refused for the user or for another member. Nothing is saved after any of these.
 */
export type LinkMemberFailure =
	| Failure
	| UserRefusal
	| { reason: 'no-such-member' }
	| { reason: 'member-is-linked' }
	| { reason: 'changed-since'; position: string; now: LinkedTo };

/** The session a start means, and whether it was there before the start arrived. */
export interface StartedSession {
	readonly session: Session;
	readonly wasThere: boolean;
}

export interface ApiOptions {
	/** Where the API is, without the /api prefix: '.' for beside the page, under its prefix. */
	baseUrl: string;
	/** The fetch to call through; SvelteKit's in a load function. */
	fetch?: (request: Request) => Promise<Response>;
	/** Called whenever the server answers that nobody is logged in: the login has ended. */
	onLoginEnded?: () => void;
	/**
	 * Called whenever the server answers that the campaign a call is about is not there: for this
	 * user it is not any more. The call itself fails with the answer's status.
	 */
	onCampaignGone?: () => void;
	/** Called whenever the server refuses a change since its campaign is archived, as `campaign-archived` is told. */
	onCampaignArchived?: () => void;
}

/**
 * The type of the server's problem for a request without a live login
 * (docs/design/errors.md, not-logged-in). It is declared with the generated
 * type, so an address that differs from the server's fails the type check.
 */
const NOT_LOGGED_IN: components['schemas']['NotLoggedIn']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-logged-in';

/** Whether a body, parsed if it was JSON, is the server's problem of this type. */
function isProblem<P extends { type: string }>(body: unknown, type: P['type']): body is P {
	return typeof body === 'object' && body !== null && 'type' in body && body.type === type;
}

/** The type of the server's problem for a change in an archived campaign, declared as the one above. */
const CAMPAIGN_ARCHIVED: components['schemas']['CampaignArchived']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#campaign-archived';

/** Whether an answer with this body, parsed if it was JSON, says the login has ended. */
function saysLoginEnded(response: Response, body: unknown): boolean {
	return response.status === 401 && isProblem(body, NOT_LOGGED_IN);
}

/** A copy of an answer's body as JSON, or `undefined` when it is none; the answer stays unread. */
async function peekJson(response: Response): Promise<unknown> {
	try {
		return await response.clone().json();
	} catch {
		return undefined;
	}
}

/**
 * Marks a call as the notebook's own. The server refuses a call that may
 * change something without it, since a page on another site cannot add it
 * (docs/design/login.md, Forged requests).
 */
const FROM_PAGE = { 'X-Requested-With': 'whatshisname' };

export function createApi({
	onLoginEnded,
	onCampaignGone,
	onCampaignArchived,
	...options
}: ApiOptions) {
	const client = createClient<paths>({ ...options, headers: FROM_PAGE });
	if (onLoginEnded || onCampaignGone || onCampaignArchived) {
		// openapi-fetch runs onResponse for every answer, whatever its status,
		// so every call made through this client is watched in one place.
		client.use({
			async onResponse({ response }) {
				if (response.ok) return undefined;
				const body = await peekJson(response);
				if (saysLoginEnded(response, body)) onLoginEnded?.();
				if (notThere(body) === NO_SUCH_CAMPAIGN) onCampaignGone?.();
				if (isProblem(body, CAMPAIGN_ARCHIVED)) onCampaignArchived?.();
				return undefined;
			}
		});
	}
	return client;
}

export type Api = ReturnType<typeof createApi>;

/**
 * Why an answer is a failure, by its status and the error body openapi-fetch
 * read; `undefined` for a success.
 */
function failureOf(response: Response, error: unknown): Failure | undefined {
	if (saysLoginEnded(response, error)) return { reason: 'login-ended' };
	if (isProblem(error, CAMPAIGN_ARCHIVED)) return { reason: 'campaign-archived' };
	if (!response.ok) return { reason: 'status', status: response.status };
	return undefined;
}

/**
 * Turn one openapi-fetch call into an Answer, telling its failures apart.
 * `refusalOf` names the refusals only this call has, from the error body.
 */
async function answerOf<T, R = never>(
	call: Promise<{ data?: T; error?: unknown; response: Response }>,
	refusalOf: (error: unknown) => R | undefined = () => undefined
): Promise<Answer<T, Failure | R>> {
	try {
		const { data, error, response } = await call;
		const refusal = response.ok ? undefined : refusalOf(error);
		if (refusal) return { ok: false, ...refusal };
		const failure = failureOf(response, error);
		if (failure) return { ok: false, ...failure };
		return data === undefined ? { ok: false, reason: 'unreadable' } : { ok: true, value: data };
	} catch (error) {
		// openapi-fetch throws a SyntaxError for a success whose body is not
		// JSON; anything else thrown is the request failing on its way.
		return { ok: false, reason: error instanceof SyntaxError ? 'unreadable' : 'unreachable' };
	}
}

/** Ask the server which software is answering, and which version of it. */
export function readVersion(api: Api): Promise<Answer<VersionInfo>> {
	return answerOf(api.GET('/api/version'));
}

/**
 * Ask the server who is logged in.
 *
 * @param signal - Aborted when the answer is no longer waited for, which is then `unreachable`.
 */
export function readCurrentUser(api: Api, signal?: AbortSignal): Promise<Answer<User>> {
	return answerOf(api.GET('/api/me', { signal: signal ?? null }));
}

/** Ask the server for the campaigns the user is part of, the oldest first. */
export function readCampaigns(api: Api): Promise<Answer<Read<Campaign[]>>> {
	return answerOf(api.GET('/api/campaigns'));
}

const NOT_AN_ADMIN: components['schemas']['NotAnAdmin']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-an-admin';

/** The refusal that what only an admin may read has beside those of any call. */
function refusalToAdmin(error: unknown): { reason: 'not-an-admin' } | undefined {
	return isProblem(error, NOT_AN_ADMIN) ? { reason: 'not-an-admin' } : undefined;
}

/**
 * Ask the server for every campaign of the notebook, the oldest first, which it gives to an admin
 * alone, part of them or not (docs/design/api.md, What only an admin may do).
 */
export function readEveryCampaign(
	api: Api
): Promise<Answer<Read<CampaignForAdmin[]>, ReadEveryCampaignFailure>> {
	return answerOf(
		api.GET('/api/admin/campaigns', { signal: AbortSignal.timeout(SAVE_TIMEOUT) }),
		refusalToAdmin
	);
}

/**
 * Ask the server for every user of the notebook who has a name, by name, which it gives to an admin
 * alone (docs/design/api.md, What only an admin may do). As for the users to link, ask again rather
 * than keep them by the `position`.
 *
 * @param signal - Aborted when the answer is no longer wanted.
 */
export function readEveryUser(
	api: Api,
	signal: AbortSignal
): Promise<Answer<Read<UserWithName[]>, ReadEveryUserFailure>> {
	return answerOf(api.GET('/api/admin/users', { signal }), refusalToAdmin);
}

/** Ask the server for a campaign's lists, in their order, the archived ones too. */
export function readLists(api: Api, campaign: string): Promise<Answer<Read<List[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/lists', { params: { path: { campaign_id: campaign } } })
	);
}

/**
 * Ask the server for a campaign's members, in the order they were added, the archived ones too.
 *
 * @param signal - Aborted when the answer is no longer waited for, which is then `unreachable`.
 */
export function readMembers(
	api: Api,
	campaign: string,
	signal?: AbortSignal
): Promise<Answer<Read<Member[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/members', {
			params: { path: { campaign_id: campaign } },
			signal: signal ?? null
		})
	);
}

/**
 * Ask the server for the users to choose from when a member is linked, by name (docs/design/api.md,
 * Users to link). Their names have no part in the `position`, so ask again rather than keep them by it.
 *
 * @param signal - Aborted when the answer is no longer wanted.
 */
export function readUsersToLink(
	api: Api,
	campaign: string,
	signal: AbortSignal
): Promise<Answer<Read<UserToLink[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/users', {
			params: { path: { campaign_id: campaign } },
			signal
		})
	);
}

/**
 * Ask the server for the one user who has exactly this `preferred_username`, whoever they are, also
 * one who is not among the users to choose from (docs/design/api.md, Users to link).
 *
 * @param username - Something besides blanks, as it was typed: capitals and the spaces around it
 *     make no difference.
 * @param signal - Aborted when the answer is no longer wanted.
 * @returns A list with that user, or an empty one when nobody has the name.
 */
export function readUserByUsername(
	api: Api,
	campaign: string,
	username: string,
	signal: AbortSignal
): Promise<Answer<Read<UserToLink[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/users', {
			params: { path: { campaign_id: campaign }, query: { preferred_username: username } },
			signal
		})
	);
}

/** Ask the server for a campaign's sessions, in their order, the latest last. */
export function readSessions(api: Api, campaign: string): Promise<Answer<Read<Session[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/sessions', {
			params: { path: { campaign_id: campaign } }
		})
	);
}

/**
 * Ask the server for a campaign's entities, of all lists together, most recently changed first.
 *
 * @param signal - Aborted when the answer is no longer waited for, which is then `unreachable`.
 */
export function readEntities(
	api: Api,
	campaign: string,
	signal?: AbortSignal
): Promise<Answer<Read<Entity[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/entities', {
			params: { path: { campaign_id: campaign } },
			signal: signal ?? null
		})
	);
}

/** Ask the server for one entity with its journal, whose entries come in the order of their sessions. */
export function readEntity(
	api: Api,
	campaign: string,
	entity: string
): Promise<Answer<Read<EntityWithJournal>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/entities/{entity_id}', {
			params: { path: { campaign_id: campaign, entity_id: entity } }
		})
	);
}

/**
 * Ask the server for the entities whose title matches what is typed, of every
 * list, the best first (docs/design/api.md, Titles that match).
 *
 * @param signal - Aborted when the answer is no longer wanted.
 */
export function readTitleMatches(
	api: Api,
	campaign: string,
	typed: string,
	signal: AbortSignal
): Promise<Answer<Read<Entity[]>>> {
	return answerOf(
		api.GET('/api/campaigns/{campaign_id}/title_matches', {
			params: { path: { campaign_id: campaign }, query: { typed } },
			signal
		})
	);
}

const REQUEST_ID_REUSED: components['schemas']['RequestIdReused_EntityWithJournal_']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#request-id-reused';

/** Whether a `request_id` came before with other content. */
function isReused(
	error: unknown
): error is components['schemas']['RequestIdReused_EntityWithJournal_'] {
	return isProblem<components['schemas']['RequestIdReused_EntityWithJournal_']>(
		error,
		REQUEST_ID_REUSED
	);
}

/**
 * Whether a `request_id` came before with other content for a campaign that the user is not
 * part of. What is typed is kept for its user, whatever the campaign, so it can be sent so.
 * The server gives null too for one that added something else than an entity, which cannot
 * happen here: each thing to add gets a `request_id` of its own.
 */
function isSavedElsewhere(error: unknown): boolean {
	return isReused(error) && error.data === null;
}

/**
 * The refusal of a `request_id` that came before with other content, with what that request
 * was about. None when that is in a campaign the user is not part of (`isSavedElsewhere`).
 */
function refusalOfReuse(
	error: unknown
): { reason: 'saved-before'; position: string; saved: EntityWithJournal } | undefined {
	return isReused(error) && error.data
		? { reason: 'saved-before', position: error.position, saved: error.data }
		: undefined;
}

/** What the server's own 404 says is not there; `undefined` for any other answer, one of something in front of it too. */
function notThere(error: unknown): string | undefined {
	return isProblem<components['schemas']['PlainProblem']>(error, 'about:blank') &&
		error.status === 404
		? (error.detail ?? '')
		: undefined;
}

/** The words of the 404 for the campaign itself: only they tell it from another thing that is not there (docs/design/errors.md, Errors without a type of their own). */
const NO_SUCH_CAMPAIGN = 'There is no such campaign';

/** The words of the 404 for a session the campaign does not have, as for the campaign. */
const NO_SUCH_SESSION = 'There is no such session in this campaign';

/** The words of the 404 for a text that mentions an entity the campaign does not have, as for a session. */
const NO_SUCH_MENTION = 'The text mentions an entity that this campaign does not have';

/** The refusals that adding an entity has beside those of any call. */
function refusalToAdd(error: unknown): Exclude<AddEntityFailure, Failure> | undefined {
	const missing = notThere(error);
	if (missing === NO_SUCH_SESSION) return { reason: 'no-such-session' };
	if (missing === NO_SUCH_MENTION) return { reason: 'no-such-mention' };
	// A campaign that is not there is no refusal of this call's own: `onCampaignGone` tells of it.
	if (missing !== undefined && missing !== NO_SUCH_CAMPAIGN) return { reason: 'no-such-list' };
	if (isSavedElsewhere(error)) return { reason: 'saved-elsewhere' };
	return refusalToStart(error) ?? refusalOfReuse(error);
}

/**
 * How long a save may take, in milliseconds, before the user is told that the
 * server did not answer. Nothing else ends a request that is never answered
 * (docs/design/reference/closing-a-dialog.md, A request without an answer). The
 * server itself gives up after 10 seconds, and a slow phone needs some of its own.
 * Reading every campaign for an admin, or the roster of any, takes no longer either.
 */
export const SAVE_TIMEOUT = 30_000;

/**
 * Ask the server to add an entity, with its first entry when it has one, whose
 * session it starts when that carries a start (docs/design/api.md, An entity with
 * its first entry). The same request can be sent again after any failure: it adds
 * the entity once, however often it arrives.
 */
export function addEntity(
	api: Api,
	campaign: string,
	entity: EntityToAdd
): Promise<Answer<AddedEntity, AddEntityFailure>> {
	const { first_entry } = entity;
	return answerOf(
		api.POST('/api/campaigns/{campaign_id}/entities', {
			params: { path: { campaign_id: campaign } },
			body: first_entry
				? { ...entity, first_entry: { ...first_entry, ...asSent(first_entry.text) } }
				: entity,
			signal: AbortSignal.timeout(SAVE_TIMEOUT)
		}),
		refusalToAdd
	);
}

const NO_SUCH_USER: components['schemas']['NoSuchUser']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#no-such-user';

const USER_HAS_A_MEMBER: components['schemas']['UserHasAMember']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#user-has-a-member';

const USERNAME_WAITED_FOR: components['schemas']['UsernameWaitedFor']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#username-waited-for';

/** The refusals of a user to link, or of a username to wait for, to a new member or to one who is there. */
function refusalOfUser(error: unknown): UserRefusal | undefined {
	if (isProblem(error, NO_SUCH_USER)) return { reason: 'no-such-user' };
	if (isProblem<components['schemas']['UserHasAMember']>(error, USER_HAS_A_MEMBER))
		return { reason: 'user-has-a-member', member: error.data };
	if (isProblem<components['schemas']['UsernameWaitedFor']>(error, USERNAME_WAITED_FOR))
		return { reason: 'username-waited-for', member: error.data };
	return undefined;
}

/** The refusals that adding a member has beside those of any call. */
function refusalToAddMember(error: unknown): Exclude<AddMemberFailure, Failure> | undefined {
	if (!isProblem<components['schemas']['RequestIdReused_Member_']>(error, REQUEST_ID_REUSED))
		return refusalOfUser(error);
	return error.data ? { reason: 'saved-before', saved: error.data } : { reason: 'saved-elsewhere' };
}

/**
 * Ask the server to add a member to a campaign (docs/design/api.md, Adding a member). The same
 * request can be sent again after any failure: it adds the member once, however often it arrives.
 * When a user has the username to wait for by then, the member is linked to them at once: the answer
 * has their `user_id`, and a `waits_for` of null.
 */
export function addMember(
	api: Api,
	campaign: string,
	member: MemberToAdd
): Promise<Answer<AddedMember, AddMemberFailure>> {
	const call = api.POST('/api/campaigns/{campaign_id}/members', {
		params: { path: { campaign_id: campaign } },
		body: member,
		signal: AbortSignal.timeout(SAVE_TIMEOUT)
	});
	return answerOf(
		// Only the status tells a member whom an earlier try added, 200, from a new one, 201.
		call.then(({ data, error, response }) => ({
			error,
			response,
			...(data && { data: { ...data, wasThere: response.status === 200 } })
		})),
		refusalToAddMember
	);
}

/** The refusals that making a campaign has beside those of any call. */
function refusalToMakeCampaign(error: unknown): Exclude<MakeCampaignFailure, Failure> | undefined {
	if (isProblem(error, NOT_AN_ADMIN)) return { reason: 'not-an-admin' };
	if (isProblem(error, NO_SUCH_USER)) return { reason: 'no-such-user' };
	return isProblem<components['schemas']['RequestIdReused_Campaign_']>(error, REQUEST_ID_REUSED)
		? { reason: 'saved-before', saved: error.data }
		: undefined;
}

/**
 * Ask the server to make a campaign with its first member, which only an admin may
 * (docs/design/api.md, Making a campaign). The same request can be sent again after any failure: it
 * makes the campaign once, however often it arrives, and each answer has it as it was made then.
 */
export function makeCampaign(
	api: Api,
	campaign: CampaignToMake
): Promise<Answer<Read<Campaign>, MakeCampaignFailure>> {
	return answerOf(
		api.POST('/api/campaigns', { body: campaign, signal: AbortSignal.timeout(SAVE_TIMEOUT) }),
		refusalToMakeCampaign
	);
}

const LIST_NAME_TAKEN: components['schemas']['ListNameTaken']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-name-taken';

/** The refusals that adding a list has beside those of any call. */
function refusalToAddList(error: unknown): Exclude<AddListFailure, Failure> | undefined {
	if (isProblem<components['schemas']['ListNameTaken']>(error, LIST_NAME_TAKEN))
		return { reason: 'list-name-taken', list: error.data };
	if (!isProblem<components['schemas']['RequestIdReused_List_']>(error, REQUEST_ID_REUSED))
		return undefined;
	return error.data ? { reason: 'saved-before', saved: error.data } : { reason: 'saved-elsewhere' };
}

/**
 * Ask the server to add a list to a campaign, after those in use (docs/design/api.md, Adding a list).
 * The same request can be sent again after any failure: it adds the list once, however often it arrives.
 */
export function addList(
	api: Api,
	campaign: string,
	list: ListToAdd
): Promise<Answer<Read<List>, AddListFailure>> {
	return answerOf(
		api.POST('/api/campaigns/{campaign_id}/lists', {
			params: { path: { campaign_id: campaign } },
			body: list,
			signal: AbortSignal.timeout(SAVE_TIMEOUT)
		}),
		refusalToAddList
	);
}

const SESSION_MOVED_ON: components['schemas']['SessionMovedOn']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#session-moved-on';

/** The refusals that starting a session has beside those of any call. */
function refusalToStart(error: unknown): Exclude<StartSessionFailure, Failure> | undefined {
	if (isProblem<components['schemas']['SessionMovedOn']>(error, SESSION_MOVED_ON))
		return { reason: 'session-moved-on', latest: error.data };
	return undefined;
}

/**
 * Ask the server to start the session that follows another. The same start can
 * be sent again after no answer or a 503: it then finds the session it started
 * before (docs/design/api.md, Starting a session).
 */
export function startSession(
	api: Api,
	campaign: string,
	start: SessionToStart
): Promise<Answer<StartedSession, StartSessionFailure>> {
	const call = api.POST('/api/campaigns/{campaign_id}/sessions/start', {
		params: { path: { campaign_id: campaign } },
		body: start,
		signal: AbortSignal.timeout(SAVE_TIMEOUT)
	});
	return answerOf(
		// Only the status tells a session that was there already, 200, from a new one, 201.
		call.then(({ data, error, response }) => ({
			error,
			response,
			...(data && { data: { session: data.data, wasThere: response.status === 200 } })
		})),
		refusalToStart
	);
}

/** The words of the 404 for an entity the campaign does not have, as for a session. */
const NO_SUCH_ENTITY = 'There is no such entity in this campaign';

const SAVED_AND_REMOVED: components['schemas']['SavedAndRemoved']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#saved-and-removed';

/** The words of the 404 for a list the campaign does not have, as for a session. */
const NO_SUCH_LIST = 'There is no such list in this campaign';

/** The refusals that adding text has beside those of any call. */
function refusalToAddText(error: unknown): Exclude<AddTextFailure, Failure> | undefined {
	switch (notThere(error)) {
		case NO_SUCH_ENTITY:
			return { reason: 'no-such-entity' };
		case NO_SUCH_SESSION:
			return { reason: 'no-such-session' };
		case NO_SUCH_LIST:
			return { reason: 'no-such-list' };
		case NO_SUCH_MENTION:
			return { reason: 'no-such-mention' };
		default:
			if (isProblem(error, SAVED_AND_REMOVED)) return { reason: 'saved-and-removed' };
			// A text keeps its entity, so that one is in the other campaign too.
			if (isSavedElsewhere(error)) return { reason: 'no-such-entity' };
			return refusalToStart(error) ?? refusalOfReuse(error);
	}
}

/**
 * Ask the server to add text to an entity's journal, and to start the session it
 * is for when it carries a start (docs/design/api.md, Adding text to a journal).
 * The same request can be sent again after any failure: it adds the text once,
 * however often it arrives.
 */
export function addText(
	api: Api,
	campaign: string,
	entity: string,
	text: TextToAdd
): Promise<Answer<AddedText, AddTextFailure>> {
	return answerOf(
		api.POST('/api/campaigns/{campaign_id}/entities/{entity_id}/journal/append', {
			params: { path: { campaign_id: campaign, entity_id: entity } },
			body: { ...text, ...asSent(text.text) },
			signal: AbortSignal.timeout(SAVE_TIMEOUT)
		}),
		refusalToAddText
	);
}

const CHANGED_SINCE: components['schemas']['ChangedSince_RefusedEntityFields_']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#changed-since';

/** The refusals that correcting an entity has beside those of any call. */
function refusalToCorrect(error: unknown): Exclude<CorrectEntityFailure, Failure> | undefined {
	if (notThere(error) === NO_SUCH_ENTITY) return { reason: 'no-such-entity' };
	if (isProblem<components['schemas']['ChangedSince_RefusedEntityFields_']>(error, CHANGED_SINCE))
		return { reason: 'changed-since', position: error.position, now: error.data };
	return undefined;
}

/**
 * Ask the server to correct an entity's title, its summary, the list it is in, or
 * several of these (docs/design/api.md, Changing: `based_on`). The same correction
 * can be sent again after any failure: a field that has the value already is not
 * changed, nor refused.
 */
export function correctEntity(
	api: Api,
	campaign: string,
	entity: string,
	correction: EntityToCorrect
): Promise<Answer<Read<EntityWithJournal>, CorrectEntityFailure>> {
	return answerOf(
		api.PATCH('/api/campaigns/{campaign_id}/entities/{entity_id}', {
			params: { path: { campaign_id: campaign, entity_id: entity } },
			body: correction,
			signal: AbortSignal.timeout(SAVE_TIMEOUT)
		}),
		refusalToCorrect
	);
}

/** The refusals that correcting a list has beside those of any call. */
function refusalToCorrectList(error: unknown): Exclude<CorrectListFailure, Failure> | undefined {
	if (notThere(error) === NO_SUCH_LIST) return { reason: 'no-such-list' };
	if (isProblem<components['schemas']['ListNameTaken']>(error, LIST_NAME_TAKEN))
		return { reason: 'list-name-taken', list: error.data };
	if (isProblem<components['schemas']['ChangedSince_RefusedListFields_']>(error, CHANGED_SINCE))
		return { reason: 'changed-since', position: error.position, now: error.data };
	return undefined;
}

/** Sends a correction of a list, whatever it is of, and waits no longer than a save may take. */
function patchList(
	api: Api,
	campaign: string,
	list: string,
	correction: components['schemas']['ListToCorrect']
) {
	return api.PATCH('/api/campaigns/{campaign_id}/lists/{list_id}', {
		params: { path: { campaign_id: campaign, list_id: list } },
		body: correction,
		signal: AbortSignal.timeout(SAVE_TIMEOUT)
	});
}

/**
 * Ask the server to correct a list's name, whether it has a checkbox, or both (docs/design/api.md,
 * Correcting a list). The same correction can be sent again after any failure, as one of an entity can.
 */
export function correctList(
	api: Api,
	campaign: string,
	list: string,
	correction: ListToCorrect
): Promise<Answer<Read<List>, CorrectListFailure>> {
	return answerOf(patchList(api, campaign, list, correction), refusalToCorrectList);
}

const INVALID_REQUEST: components['schemas']['InvalidRequest']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request';

/** Whether a refusal says that the list cannot have the place that was sent. */
const isAboutPlace = (error: unknown): boolean =>
	isProblem<components['schemas']['InvalidRequest']>(error, INVALID_REQUEST) &&
	error.errors.some(({ place }) => place.join() === 'body,place');

/** The refusals that moving a list has beside those of any call. */
function refusalToMoveList(error: unknown): Exclude<MoveListFailure, Failure> | undefined {
	if (notThere(error) === NO_SUCH_LIST) return { reason: 'no-such-list' };
	if (isProblem(error, CHANGED_SINCE)) return { reason: 'changed-since' };
	return isAboutPlace(error) ? { reason: 'no-such-place' } : undefined;
}

/**
 * Ask the server to move a list to another place among the lists in use (docs/design/api.md,
 * Correcting a list). The same move can be sent again after any failure: a list that has the place
 * already is not moved, nor refused, also one that was archived since and keeps that place.
 */
export function moveList(
	api: Api,
	campaign: string,
	list: string,
	move: ListToMove
): Promise<Answer<Read<List>, MoveListFailure>> {
	return answerOf(patchList(api, campaign, list, move), refusalToMoveList);
}

const LAST_LIST_IN_USE: components['schemas']['LastListInUse']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#last-list-in-use';

/** The refusals that archiving a list and bringing one back have beside those of any call. */
function refusalToArchiveList(error: unknown): Exclude<ArchiveListFailure, Failure> | undefined {
	if (isProblem(error, LAST_LIST_IN_USE)) return { reason: 'last-list-in-use' };
	return refusalToCorrectList(error);
}

/**
 * Ask the server to archive a list or to bring one back (docs/design/api.md, Correcting a list).
 * Either can be asked again after any failure: a list that is so already stays as it is, also since
 * someone else did it.
 */
export function archiveOrBringBackList(
	api: Api,
	campaign: string,
	list: string,
	correction: ListToArchive
): Promise<Answer<Read<List>, ArchiveListFailure>> {
	return answerOf(patchList(api, campaign, list, correction), refusalToArchiveList);
}

/** The `detail` of the 404 for such a member, as for an entity. */
const NO_SUCH_MEMBER = 'There is no such member in this campaign';

/** The refusals that correcting a member has beside those of any call. */
function refusalToCorrectMember(
	error: unknown
): Exclude<CorrectMemberFailure, Failure> | undefined {
	if (notThere(error) === NO_SUCH_MEMBER) return { reason: 'no-such-member' };
	if (isProblem<components['schemas']['ChangedSince_RefusedMemberFields_']>(error, CHANGED_SINCE))
		return { reason: 'changed-since', position: error.position, now: error.data };
	return undefined;
}

/** Sends a correction of a member, whatever it is of, and waits no longer than a save may take. */
function patchMember(
	api: Api,
	campaign: string,
	member: string,
	correction: components['schemas']['MemberToCorrect']
) {
	return api.PATCH('/api/campaigns/{campaign_id}/members/{member_id}', {
		params: { path: { campaign_id: campaign, member_id: member } },
		body: correction,
		signal: AbortSignal.timeout(SAVE_TIMEOUT)
	});
}

/**
 * Ask the server to correct a member's name, also of one who is archived, to archive one or to
 * bring one back (docs/design/api.md, Correcting a member). The same correction can be sent again after any failure, as one of an
 * entity can.
 */
export function correctMember(
	api: Api,
	campaign: string,
	member: string,
	correction: MemberToCorrect
): Promise<Answer<Read<Member>, CorrectMemberFailure>> {
	return answerOf(patchMember(api, campaign, member, correction), refusalToCorrectMember);
}

const MEMBER_IS_LINKED: components['schemas']['MemberIsLinked']['type'] =
	'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#member-is-linked';

/** The refusals that a change of whom a member is linked to or waits for has beside those of any call. */
function refusalToLink(error: unknown): Exclude<LinkMemberFailure, Failure> | undefined {
	if (notThere(error) === NO_SUCH_MEMBER) return { reason: 'no-such-member' };
	if (isProblem(error, MEMBER_IS_LINKED)) return { reason: 'member-is-linked' };
	if (isProblem<components['schemas']['ChangedSince_RefusedMemberFields_']>(error, CHANGED_SINCE)) {
		// One that is left out is null: a member never has both, and one who had neither has it null still.
		const { user_id = null, waits_for = null } = error.data;
		return { reason: 'changed-since', position: error.position, now: { user_id, waits_for } };
	}
	return refusalOfUser(error);
}

/**
 * Ask the server to link a user to a member who was read without one and who waited for nobody
 * (docs/design/api.md, Linking a user). It never puts the user in the place of another. The same link
 * can be sent again after any failure: one that arrived before changes nothing.
 */
export function linkMember(
	api: Api,
	campaign: string,
	member: string,
	link: LinkToMake
): Promise<Answer<Read<Member>, LinkMemberFailure>> {
	return answerOf(patchMember(api, campaign, member, link), refusalToLink);
}

/**
 * Ask the server to unlink the user whom a member has (docs/design/api.md, Correcting a member). It
 * can be sent again after any failure: a member who has no user stays as they are, also one who waits
 * for someone by now.
 *
 * @param basedOn - The position of the read in which the member had the user whom it is about.
 */
export function unlinkMember(
	api: Api,
	campaign: string,
	member: string,
	basedOn: string
): Promise<Answer<Read<Member>, LinkMemberFailure>> {
	const correction = { based_on: basedOn, user_id: null };
	return answerOf(patchMember(api, campaign, member, correction), refusalToLink);
}

/**
 * Ask the server to have a member who was read without a user, and who waited for nobody, wait for a
 * username (docs/design/api.md, Waiting for a user). When a user has it by then, the member is linked
 * to them at once: the answer has their `user_id`, and a `waits_for` of null. The same can be sent
 * again after any failure, as a link can.
 */
export function waitForUsername(
	api: Api,
	campaign: string,
	member: string,
	wait: WaitToMake
): Promise<Answer<Read<Member>, LinkMemberFailure>> {
	return answerOf(patchMember(api, campaign, member, wait), refusalToLink);
}

/**
 * Ask the server to have a member wait for nobody any more (docs/design/api.md, Waiting for a user).
 * It changes nothing for one who was linked to a user meanwhile: the answer then has their `user_id`.
 *
 * @param basedOn - The position of the read in which the member waited for the username that is to go.
 */
export function stopWaiting(
	api: Api,
	campaign: string,
	member: string,
	basedOn: string
): Promise<Answer<Read<Member>, LinkMemberFailure>> {
	const correction = { based_on: basedOn, waits_for: null };
	return answerOf(patchMember(api, campaign, member, correction), refusalToLink);
}

/** Sends a correction of a campaign, whatever it is of, and waits no longer than a save may take. */
function patchCampaign(
	api: Api,
	campaign: string,
	correction: components['schemas']['CampaignToCorrect']
) {
	return api.PATCH('/api/campaigns/{campaign_id}', {
		params: { path: { campaign_id: campaign } },
		body: correction,
		signal: AbortSignal.timeout(SAVE_TIMEOUT)
	});
}

/** The refusal that correcting a campaign has beside those of any call. */
function refusalToCorrectCampaign(
	error: unknown
): Exclude<CorrectCampaignFailure, Failure> | undefined {
	return isProblem<components['schemas']['ChangedSince_RefusedCampaignFields_']>(
		error,
		CHANGED_SINCE
	)
		? { reason: 'changed-since', position: error.position, now: error.data }
		: undefined;
}

/**
 * Ask the server to correct a campaign's name, the number of its first session or both
 * (docs/design/api.md, Correcting a campaign). The number of every other session moves with
 * that one. The same correction can be sent again after any failure, as one of an entity can.
 * The answer's campaign is not the page's: its numbers are null for an admin who is not part of
 * it, to whom one with a number in it is refused as for a campaign that is not there.
 */
export function correctCampaign(
	api: Api,
	campaign: string,
	correction: CampaignToCorrect
): Promise<Answer<Read<CorrectedCampaign>, CorrectCampaignFailure>> {
	return answerOf(patchCampaign(api, campaign, correction), refusalToCorrectCampaign);
}

/**
 * Ask the server to archive a campaign or to bring it back (docs/design/api.md, Correcting a
 * campaign). It can be asked again after any failure. One to bring back that is in use already,
 * also since someone else brought it back, stays as it is; one to archive that is archived already
 * is refused as any correction of it is, with `campaign-archived`. The answer's campaign is not
 * the page's: its numbers are null for an admin who is not part of it any more.
 */
export function archiveOrBringBack(
	api: Api,
	campaign: string,
	correction: CampaignToArchive
): Promise<Answer<Read<CorrectedCampaign>, ArchiveCampaignFailure>> {
	return answerOf(patchCampaign(api, campaign, correction), refusalToCorrectCampaign);
}

/** The `detail` of the 404 for such an entry (docs/design/errors.md, Errors without a type of their own). */
const NO_SUCH_ENTRY = 'There is no such entry in this campaign';

/** The refusals that correcting an entry has beside those of any call. */
function refusalToCorrectEntry(error: unknown): Exclude<CorrectEntryFailure, Failure> | undefined {
	const missing = notThere(error);
	if (missing === NO_SUCH_ENTRY) return { reason: 'no-such-entry' };
	if (missing === NO_SUCH_LIST) return { reason: 'no-such-list' };
	if (missing === NO_SUCH_MENTION) return { reason: 'no-such-mention' };
	if (isProblem(error, SAVED_AND_REMOVED)) return { reason: 'saved-and-removed' };
	if (isProblem<components['schemas']['ChangedSince_RefusedEntryFields_']>(error, CHANGED_SINCE))
		return { reason: 'changed-since', position: error.position, now: error.data };
	// As a text keeps its entity, a correction keeps its entry.
	if (isSavedElsewhere(error)) return { reason: 'no-such-entry' };
	return refusalOfReuse(error);
}

/**
 * Ask the server to replace the text of an entry, or to remove the entry with an empty
 * text (docs/design/api.md, Correcting an entry). The answer is the entity whose journal
 * the entry is in. The same correction can be sent again after any failure, as one of an
 * entity can; with entities to add only with the same `based_on` and `request_id`.
 */
export function correctEntry(
	api: Api,
	campaign: string,
	entry: string,
	{ request_id, ...correction }: EntryToCorrect
): Promise<Answer<Read<EntityWithJournal>, CorrectEntryFailure>> {
	const sent = asSent(correction.text);
	return answerOf(
		api.PATCH('/api/campaigns/{campaign_id}/entries/{entry_id}', {
			params: { path: { campaign_id: campaign, entry_id: entry } },
			// The server takes neither without the other.
			body: {
				...correction,
				...sent,
				...(sent.new_entities && request_id !== undefined && { request_id })
			},
			signal: AbortSignal.timeout(SAVE_TIMEOUT)
		}),
		refusalToCorrectEntry
	);
}

/**
 * Ask the server to end this user's login session; the login service's own
 * session stays. A 404 means this login has no logout (a developer's fixed
 * name), a 503 that the user is still logged in. The answer has no body, so
 * success is `null`.
 */
export async function logOut(api: Api): Promise<Answer<null>> {
	try {
		const { error, response } = await api.POST('/api/logout');
		const failure = failureOf(response, error);
		return failure ? { ok: false, ...failure } : { ok: true, value: null };
	} catch {
		return { ok: false, reason: 'unreachable' };
	}
}
