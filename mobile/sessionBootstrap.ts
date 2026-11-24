export async function loadSessionSnapshot<
  T extends { linked: boolean; vaultLocked: boolean; selfIds?: string[] },
  G,
>(
  request: (path: string) => Promise<any>,
): Promise<{ me: T; groups: G[] | null }> {
  let me: T = await request("/me");
  const groups: G[] | null =
    me.linked && !me.vaultLocked ? await request("/groups") : null;
  // Group refresh resolves our phone-number/ACI aliases on first connection.
  if (groups && me.selfIds?.length === 1) me = await request("/me").catch(() => me);
  return { me, groups };
}
