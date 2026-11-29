/** 베팅오목 공용 판정. 서버 엔진, 연습 봇, 화면, 설명서가 같이 쓴다. */
export const OMOK_SIZE = 15;
export const OMOK_CELLS = OMOK_SIZE * OMOK_SIZE;
/** 매 턴 시작에 각자 받는 칩 */
export const OMOK_INCOME = 10;
/** 한 턴에 베팅하는 돌 수(빈자리가 모자라면 남은 만큼) */
export const OMOK_CANDIDATES = 3;
/** 가로, 세로, 오른쪽 아래 대각선, 왼쪽 아래 대각선 */
export const OMOK_DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

/** 칸마다 주인 id. 빈칸은 null */
export type OmokBoard = (string | null)[];

export const omokRow = (cell: number) => Math.floor(cell / OMOK_SIZE);
export const omokCol = (cell: number) => cell % OMOK_SIZE;
export const omokCell = (row: number, col: number) => row * OMOK_SIZE + col;
export const omokInside = (row: number, col: number) => row >= 0 && row < OMOK_SIZE && col >= 0 && col < OMOK_SIZE;
export const isOmokCell = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < OMOK_CELLS;
/** 열 A~O, 행 1~15. 예: 가운데는 H8 */
export const omokCellName = (cell: number) => `${String.fromCharCode(65 + omokCol(cell))}${omokRow(cell) + 1}`;
export const emptyOmokBoard = (): OmokBoard => new Array<string | null>(OMOK_CELLS).fill(null);
export const omokEmptyCells = (board: OmokBoard) => board.flatMap((owner, cell) => owner === null ? [cell] : []);
/** 이번 턴에 고를 돌 수 */
export const omokPickCount = (board: OmokBoard) => Math.min(OMOK_CANDIDATES, omokEmptyCells(board).length);

/**
 * 한 사람의 오목 줄. 한 방향으로 끊기지 않고 5개 이상 이어진 돌을 한 줄로 센다.
 * 6개가 이어져도 1개이고, 방향이 다르면 따로 센다(가로·세로 교차 = 2개).
 */
export function omokLines(board: OmokBoard, ownerId: string): number[][] {
  const lines: number[][] = [];
  for (const [dr, dc] of OMOK_DIRECTIONS) for (let cell = 0; cell < OMOK_CELLS; cell++) {
    if (board[cell] !== ownerId) continue;
    const row = omokRow(cell), col = omokCol(cell);
    // 줄의 첫 돌에서만 센다.
    if (omokInside(row - dr, col - dc) && board[omokCell(row - dr, col - dc)] === ownerId) continue;
    const run: number[] = [];
    for (let r = row, c = col; omokInside(r, c) && board[omokCell(r, c)] === ownerId; r += dr, c += dc) run.push(omokCell(r, c));
    if (run.length >= 5) lines.push(run);
  }
  return lines;
}

export const omokStoneCount = (board: OmokBoard, ownerId: string) => board.filter(owner => owner === ownerId).length;
/** 쓰고 남은 칩의 절반(소수점 버림)이 다음 턴으로 넘어간다. */
export const omokCarry = (chips: number, spent: number) => Math.floor(Math.max(0, chips - spent) / 2);
export const omokSum = (amounts: number[]) => amounts.reduce((sum, value) => sum + value, 0);

/** 베팅이 규칙에 맞으면 null, 아니면 이유. 돌마다 1개 이상, 합계는 보유 칩 이하. */
export function omokBetError(amounts: unknown, count: number, chips: number): string | null {
  if (!Array.isArray(amounts) || amounts.length !== count) return `돌 ${count}개 모두에 베팅해야 합니다.`;
  if (!amounts.every(value => Number.isInteger(value))) return "칩은 정수로만 걸 수 있습니다.";
  if (amounts.some(value => value < 1)) return "모든 돌에 칩을 1개 이상 걸어야 합니다.";
  if (omokSum(amounts) > chips) return `보유 칩 ${chips}개를 넘게 걸 수 없습니다.`;
  return null;
}

/** 더 많이 건 사람이 가져가고, 같으면 후공이 가져간다. */
export const omokStoneWinner = (leaderBet: number, followerBet: number, leaderId: string, followerId: string) =>
  leaderBet > followerBet ? leaderId : followerId;
