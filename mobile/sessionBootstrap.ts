export async function loadSessionSnapshot<
  T extends { linked: boolean; vaultLocked: boolean },
  G,
>(
  request: (path: string) => Promise<any>,
): Promise<{ me: T; groups: G[] | null }> {
  const me: T = await request("/me");
  const groups: G[] | null =
    me.linked && !me.vaultLocked ? await request("/groups") : null;
  return { me, groups };
}
