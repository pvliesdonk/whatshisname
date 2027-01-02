// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The server's own refusals, as a test's stand-in for the server gives them
// (docs/design/errors.md). The bodies have the generated types, so one that no
// longer matches the API's description fails the type check. No Vitest here:
// the browser tests use this module too.

import type { components } from '#lib/api/generated/schema.ts';

const notLoggedInProblem: components['schemas']['NotLoggedIn'] = {
	type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-logged-in',
	title: 'Not logged in',
	status: 401
};

/**
 * What the server answers under /api to a request without a live login
 * session, in parts: a browser test passes it to `route.fulfill`.
 */
export const NOT_LOGGED_IN = {
	status: notLoggedInProblem.status,
	headers: { 'Content-Type': 'application/problem+json', 'Cache-Control': 'no-store' },
	body: JSON.stringify(notLoggedInProblem)
};

/** What the server answers to an entity, a text, a correction, a member, a list or a campaign whose `request_id` came before with other content, which was about `saved`; null for one in a campaign that the user is not part of. */
export function savedBefore(
	saved:
		| components['schemas']['EntityWithJournal']
		| components['schemas']['Member']
		| components['schemas']['List']
		| components['schemas']['Campaign']
		| null,
	position = 'a-position'
): Response {
	const problem: Omit<components['schemas']['RequestIdReused_EntityWithJournal_'], 'data'> & {
		data: typeof saved;
	} = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#request-id-reused',
		title: 'Another request with this request_id was saved before',
		status: 409,
		position,
		data: saved
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a text, or a correction that adds entities, which it had already and whose entry was removed since. */
export function savedAndRemoved(): Response {
	const problem: components['schemas']['SavedAndRemoved'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#saved-and-removed',
		title: 'This text was saved, and its entry was emptied since',
		status: 410
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a start after which the campaign has moved on, with the campaign's latest one. */
export function sessionMovedOn(latest: components['schemas']['Session'] | null): Response {
	const problem: components['schemas']['SessionMovedOn'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#session-moved-on',
		title: 'The campaign has moved on since the session this start follows',
		status: 409,
		position: 'a-position',
		data: latest
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a correction of fields that were changed after its `based_on`, with each as it is now. */
export function changedSince(
	position: string,
	now:
		| components['schemas']['RefusedCampaignFields']
		| components['schemas']['RefusedEntityFields']
		| components['schemas']['RefusedEntryFields']
		| components['schemas']['RefusedListFields']
		| components['schemas']['RefusedMemberFields']
): Response {
	const problem: Omit<components['schemas']['ChangedSince_RefusedEntityFields_'], 'data'> & {
		data: typeof now;
	} = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#changed-since',
		title: 'What the correction would overwrite was changed after based_on',
		status: 409,
		position,
		data: now
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a link of a member to a user that the notebook does not have. */
export function noSuchUser(): Response {
	const problem: components['schemas']['NoSuchUser'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#no-such-user',
		title: 'There is no such user',
		status: 404
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a link to a user who has a member in the campaign already, with that member. */
export function userHasAMember(
	member: components['schemas']['Member'],
	position = 'a-position'
): Response {
	const problem: components['schemas']['UserHasAMember'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#user-has-a-member',
		title: 'The user has a member in this campaign',
		status: 409,
		position,
		data: member
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a wait for a username that another member of the campaign waits for already, with that member. */
export function usernameWaitedFor(
	member: components['schemas']['Member'],
	position = 'a-position'
): Response {
	const problem: components['schemas']['UsernameWaitedFor'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#username-waited-for',
		title: 'Another member of the campaign waits for that name',
		status: 409,
		position,
		data: member
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a list whose name another list in use has, with that list. */
export function listNameTaken(
	list: components['schemas']['List'],
	position = 'a-position'
): Response {
	const problem: components['schemas']['ListNameTaken'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-name-taken',
		title: 'Another list in use has that name',
		status: 409,
		position,
		data: list
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to archiving the one list that is in use. */
export function lastListInUse(): Response {
	const problem: components['schemas']['LastListInUse'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#last-list-in-use',
		title: 'A campaign keeps at least one list in use',
		status: 409
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a link of a member who is linked to another user. */
export function memberIsLinked(): Response {
	const problem: components['schemas']['MemberIsLinked'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#member-is-linked',
		title: 'The member is linked to another user',
		status: 409
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to any change in an archived campaign but bringing it back. */
export function campaignArchived(): Response {
	const problem: components['schemas']['CampaignArchived'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#campaign-archived',
		title: 'The campaign is archived, and nothing in it changes until it is brought back',
		status: 409
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to what only an admin may ask, from a user who is not one. */
export function notAnAdmin(): Response {
	const problem: components['schemas']['NotAnAdmin'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-an-admin',
		title: 'Only an admin may do this',
		status: 403
	};
	return Response.json(problem, { status: problem.status });
}

function notThere(detail: string): Response {
	const problem: components['schemas']['PlainProblem'] = {
		type: 'about:blank',
		title: 'Not Found',
		status: 404,
		detail
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to any request in a campaign that it has not, or not for this user. */
export function noSuchCampaign(): Response {
	return notThere('There is no such campaign');
}

/** What the server answers to an entity, also one that a text mentions, for a list the campaign does not have. */
export function noSuchList(): Response {
	return notThere('There is no such list in this campaign');
}

/** What the server answers to a move of a list to a place that it cannot have. */
export function noSuchPlace(): Response {
	const problem: components['schemas']['InvalidRequest'] = {
		type: 'https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request',
		title: "The request does not fit the API's description",
		status: 422,
		errors: [{ place: ['body', 'place'], kind: 'value_error' }]
	};
	return Response.json(problem, { status: problem.status });
}

/** What the server answers to a text about an entity the campaign does not have. */
export function noSuchEntity(): Response {
	return notThere('There is no such entity in this campaign');
}

/** What the server answers to the correction of an entry the campaign does not have. */
export function noSuchEntry(): Response {
	return notThere('There is no such entry in this campaign');
}

/** What the server answers to the correction of a member the campaign does not have. */
export function noSuchMember(): Response {
	return notThere('There is no such member in this campaign');
}

/** What the server answers to a text for a session the campaign does not have. */
export function noSuchSession(): Response {
	return notThere('There is no such session in this campaign');
}

/** What the server answers to a text that mentions an entity the campaign does not have. */
export function noSuchMention(): Response {
	return notThere('The text mentions an entity that this campaign does not have');
}

/** The same answer as a `Response`, a new one each time, since a body is read once. */
export function notLoggedIn(): Response {
	const { body, ...init } = NOT_LOGGED_IN;
	return new Response(body, init);
}
