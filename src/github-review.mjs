const pageSize = 20;
export const threadCommentLimit = 8;
const actor = 'author { __typename login ... on Node { id } }';
const selections = {
  reviews: `id fullDatabaseId state submittedAt lastEditedAt includesCreatedEdit authorAssociation ${actor} commit { oid } body`,
  reviewThreads: `id path diffSide line originalLine isResolved isOutdated resolvedBy { login }
    comments(first: ${threadCommentLimit}) { totalCount pageInfo { hasNextPage } nodes {
      id fullDatabaseId originalCommit { oid } commit { oid } pullRequestReview { fullDatabaseId commit { oid } }
      createdAt updatedAt lastEditedAt includesCreatedEdit replyTo { id } ${actor} body
    } }`,
};

// GitHub transports GraphQL over POST; these two fixed operations are queries.
// Only validated identity and opaque cursor variables enter the arguments.
export async function readReviewConnection(request, repository, expected, connection) {
  const rows = [];
  const seen = new Set();
  const numericIds = new Set();
  const cursors = new Set();
  let total = null;
  let context = null;
  let after = null;
  const query = `query($owner: String!, $name: String!, $number: Int!, $after: String) {
    repository(owner: $owner, name: $name) { nameWithOwner databaseId pullRequest(number: $number) {
      fullDatabaseId number headRefOid baseRefOid ${actor} comments { totalCount }
      ${connection}(first: ${pageSize}, after: $after) { totalCount pageInfo { hasNextPage endCursor } nodes { ${selections[connection]} } }
    } }
  }`;
  const stop = (state, reason, status) => ({ state: rows.length ? 'incomplete' : state, reason, status, rows, context });
  for (let page = 0; page < 3; page++) {
    const [owner, name] = repository?.split('/') ?? [];
    const result = await request(repository && expected.number <= 2147483647
      ? ['--method', 'POST', '--include', 'graphql', '--raw-field', `query=${query}`, '--raw-field', `owner=${owner}`,
          '--raw-field', `name=${name}`, '--field', `number=${expected.number}`, ...(after ? ['--raw-field', `after=${after}`] : [])]
      : null);
    if (result.state !== 'available') {
      return stop(result.state, result.state, result.status);
    }
    const errors = result.body?.errors;
    if (errors !== undefined && errors !== null && (!Array.isArray(errors) || errors.length)) {
      return stop('unavailable', 'graphql-errors', result.status);
    }
    const repo = result.body?.data?.repository;
    const pr = repo?.pullRequest;
    if (!pr) {
      return stop('unavailable', 'pull-request-not-visible', result.status);
    }
    if (typeof repo.nameWithOwner !== 'string' || repo.nameWithOwner.toLowerCase() !== repository || repo.databaseId !== expected.repositoryId
      || pr.fullDatabaseId !== String(expected.id) || pr.number !== expected.number) {
      return stop('mismatched', 'pull-request-identity', result.status);
    }
    if (pr.headRefOid !== expected.head || pr.baseRefOid !== expected.base) {
      return stop('changed', 'pull-request-snapshot', result.status);
    }
    const nextContext = { author: pr.author, commentCount: pr.comments?.totalCount };
    const data = pr[connection];
    const nodes = data?.nodes;
    const info = data?.pageInfo;
    const count = data?.totalCount;
    total ??= count;
    if (!Number.isSafeInteger(count) || count < 0 || total !== count || !Array.isArray(nodes) || nodes.length > pageSize
      || typeof info?.hasNextPage !== 'boolean' || rows.length + nodes.length > total || (info.hasNextPage && !nodes.length)
      || (context && JSON.stringify(context) !== JSON.stringify(nextContext))) {
      return stop('incomplete', 'page-invalid', result.status);
    }
    for (const node of nodes) {
      const db = node?.fullDatabaseId;
      if (typeof node?.id !== 'string' || !node.id || seen.has(node.id) || (db && numericIds.has(db))) {
        return stop('incomplete', 'identity-invalid-or-duplicate', result.status);
      }
      seen.add(node.id);
      if (db) {
        numericIds.add(db);
      }
    }
    rows.push(...nodes);
    context = nextContext;
    if (!info.hasNextPage) {
      return rows.length === total
        ? { state: 'complete', reason: null, status: result.status, rows, context }
        : stop('incomplete', 'page-missing', result.status);
    }
    after = info.endCursor;
    if (rows.length === total || typeof after !== 'string' || !after || after.length > 1024 || /[\p{Cc}\p{Cf}]/u.test(after) || cursors.has(after)) {
      return stop('incomplete', 'cursor-invalid-or-repeated', result.status);
    }
    cursors.add(after);
  }
  return stop('incomplete', 'page-limit', 200);
}
