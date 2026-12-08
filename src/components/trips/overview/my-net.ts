/** The signed-in member's net balance; members with no expenses yet count as settled. */
export function myNet(balances: { userId: string; netMinor: number }[], userId: string): number {
  return balances.find((b) => b.userId === userId)?.netMinor ?? 0;
}
