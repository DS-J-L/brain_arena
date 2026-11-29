import {
  OMOK_INCOME, OMOK_SIZE, emptyOmokBoard, isOmokCell, omokBetError, omokCarry, omokCell, omokCol, omokEmptyCells, omokLines,
  omokPickCount, omokRow, omokStoneCount, omokStoneWinner, omokSum,
  type BettingOmokEndReason, type BettingOmokTurn, type BettingOmokView, type OmokBoard,
} from "@brain-arena/shared";
import type { GameEngine, GameResult } from "./gameEngine.js";

// turn은 화면이 보고 있던 턴 번호다. 시간 초과 자동 처리와 클릭이 겹쳐도 다음 턴에 잘못 들어가지 않는다.
export type BettingOmokAction =
  | { type: "PICK"; cells: number[]; turn: number }
  | { type: "BET"; amounts: number[]; turn: number };

export interface BettingOmokState {
  /** 자리 순서. 0번이 흑, 1번이 백 */
  playerIds: string[];
  phase: BettingOmokView["phase"];
  turn: number;
  leaderId: string;
  board: OmokBoard;
  candidates: number[];
  /** 이번 턴 보유 칩(이월 + 지급). 서버에만 있다. */
  chips: Record<string, number>;
  /** 이번 턴 비공개 베팅. 서버에만 있다. */
  bets: Record<string, number[] | null>;
  autoIds: string[];
  autoPick: boolean;
  history: BettingOmokTurn[];
  endReason: BettingOmokEndReason | null;
  winnerId: string | null;
  isDraw: boolean;
  deadline: number | null;
}

export const BETTING_OMOK_TIMES = { PICK: 30_000, BET: 40_000, REVEAL: 5_000 };
const follower = (state: BettingOmokState) => state.playerIds.find(id => id !== state.leaderId)!;
const ended = (state: BettingOmokState) => !!state.winnerId || state.isDraw;

/** 시간 초과 때 고를 자리: 기존 돌 2칸 안의 빈자리 중 무작위, 판이 비었으면 가운데 근처. */
function autoCells(board: OmokBoard) {
  const empty = omokEmptyCells(board), stones = board.flatMap((owner, cell) => owner ? [cell] : []);
  const anchors = stones.length ? stones : [omokCell(OMOK_SIZE >> 1, OMOK_SIZE >> 1)];
  const near = empty.filter(cell => anchors.some(a => Math.max(Math.abs(omokRow(a) - omokRow(cell)), Math.abs(omokCol(a) - omokCol(cell))) <= 2));
  const pool = near.length >= omokPickCount(board) ? near : empty;
  return pool.map(cell => ({ cell, key: Math.random() })).sort((a, b) => a.key - b.key).slice(0, omokPickCount(board)).map(p => p.cell);
}

function startBet(state: BettingOmokState, cells: number[], auto: boolean, now: number) {
  state.candidates = [...cells];
  state.autoPick = auto;
  state.phase = "BET";
  state.bets = Object.fromEntries(state.playerIds.map(id => [id, null]));
  state.autoIds = [];
  state.deadline = now + BETTING_OMOK_TIMES.BET;
}

/** 돌 3개를 모두 반영한 뒤 두 사람의 오목을 함께 본다. */
function judge(state: BettingOmokState) {
  const [a, b] = state.playerIds;
  const lines = { [a]: omokLines(state.board, a).length, [b]: omokLines(state.board, b).length };
  const stones = { [a]: omokStoneCount(state.board, a), [b]: omokStoneCount(state.board, b) };
  let diff = 0, reason: BettingOmokEndReason | null = null;
  if (lines[a] || lines[b]) {
    if (!lines[a] || !lines[b]) { diff = lines[a] - lines[b]; reason = "OMOK"; }
    else if (lines[a] !== lines[b]) { diff = lines[a] - lines[b]; reason = "MORE_OMOK"; }
    else if (stones[a] !== stones[b]) { diff = stones[a] - stones[b]; reason = "MORE_STONES"; }
    else reason = "TIE";
  } else if (omokEmptyCells(state.board).length === 0) reason = "BOARD_FULL";
  if (!reason) return false;
  state.endReason = reason;
  state.winnerId = diff > 0 ? a : diff < 0 ? b : null;
  state.isDraw = diff === 0;
  state.deadline = null;
  return true;
}

function reveal(state: BettingOmokState, now: number) {
  const leader = state.leaderId, other = follower(state);
  const bets = Object.fromEntries(state.playerIds.map(id => [id, [...state.bets[id]!]]));
  const winners = state.candidates.map((cell, i) => omokStoneWinner(bets[leader][i], bets[other][i], leader, other));
  winners.forEach((id, i) => { state.board[state.candidates[i]] = id; });
  state.history.push({ turn: state.turn, leaderId: leader, cells: [...state.candidates], bets, winners, autoIds: [...state.autoIds], autoPick: state.autoPick });
  state.phase = "REVEAL";
  if (!judge(state)) state.deadline = now + BETTING_OMOK_TIMES.REVEAL;
}

/** 칩 이월(남은 칩의 절반, 버림) → 선공·후공 교대 → 칩 10개 지급 → 새 선공의 위치 선택. */
function nextTurn(state: BettingOmokState, now: number) {
  for (const id of state.playerIds) state.chips[id] = omokCarry(state.chips[id], omokSum(state.bets[id] ?? [])) + OMOK_INCOME;
  state.leaderId = follower(state);
  state.turn++;
  state.phase = "PICK";
  state.candidates = [];
  state.bets = Object.fromEntries(state.playerIds.map(id => [id, null]));
  state.autoIds = [];
  state.autoPick = false;
  state.deadline = now + BETTING_OMOK_TIMES.PICK;
}

/** 제한 시간: 위치는 기존 돌 근처에서 무작위, 베팅은 돌마다 최소 1개. 공개 화면이 끝나면 다음 턴. */
export function advanceBettingOmokPhase(state: BettingOmokState, now = Date.now()): BettingOmokState {
  if (ended(state) || state.deadline === null || now < state.deadline) return state;
  const next = structuredClone(state);
  if (next.phase === "PICK") startBet(next, autoCells(next.board), true, now);
  else if (next.phase === "BET") {
    for (const id of next.playerIds) if (!next.bets[id]) { next.bets[id] = next.candidates.map(() => 1); next.autoIds.push(id); }
    reveal(next, now);
  } else nextTurn(next, now);
  return next;
}

export const bettingOmokEngine: GameEngine<BettingOmokState, BettingOmokAction, BettingOmokView> = {
  createInitialState(ids) {
    if (ids.length !== 2 || new Set(ids).size !== 2) throw new Error("서로 다른 2명의 플레이어가 필요합니다.");
    // 첫 선공은 무작위. 첫 선공이 흑(0번 자리)이고 색은 끝까지 그대로다.
    const seats = Math.random() < .5 ? [...ids] : [ids[1], ids[0]];
    return {
      playerIds: seats, phase: "PICK", turn: 1, leaderId: seats[0], board: emptyOmokBoard(), candidates: [],
      chips: Object.fromEntries(seats.map(id => [id, OMOK_INCOME])), bets: Object.fromEntries(seats.map(id => [id, null])),
      autoIds: [], autoPick: false, history: [], endReason: null, winnerId: null, isDraw: false, deadline: Date.now() + BETTING_OMOK_TIMES.PICK,
    };
  },
  validateAction(state, playerId, action) {
    if (ended(state) || !state.playerIds.includes(playerId) || action.turn !== state.turn) return false;
    if (state.deadline === null || Date.now() >= state.deadline) return false;
    if (action.type === "PICK") {
      const cells = action.cells;
      return state.phase === "PICK" && playerId === state.leaderId && Array.isArray(cells) && cells.length === omokPickCount(state.board)
        && cells.every(cell => isOmokCell(cell) && state.board[cell] === null) && new Set(cells).size === cells.length;
    }
    return action.type === "BET" && state.phase === "BET" && state.bets[playerId] === null
      && omokBetError(action.amounts, state.candidates.length, state.chips[playerId]) === null;
  },
  applyAction(state, playerId, action) {
    if (!this.validateAction(state, playerId, action)) {
      if (action.type === "BET" && state.phase === "BET" && state.bets[playerId] === null) {
        const reason = omokBetError(action.amounts, state.candidates.length, state.chips[playerId]);
        if (reason) throw new Error(reason);
      }
      throw new Error(action.type === "PICK" ? "고를 수 없는 위치입니다. 서로 다른 빈자리를 골라 주세요." : "지금은 베팅할 수 없습니다.");
    }
    const next = structuredClone(state), now = Date.now();
    if (action.type === "PICK") startBet(next, action.cells, false, now);
    else {
      next.bets[playerId] = [...action.amounts];
      if (next.playerIds.every(id => next.bets[id])) reveal(next, now);
    }
    return next;
  },
  getPlayerView(state, playerId) {
    // 상대 칩 잔액과 이번 턴 상대 베팅은 보내지 않는다. 베팅은 공개된 뒤 history로만 전달된다.
    return structuredClone({
      kind: "BETTING_OMOK", phase: state.phase, playerIds: state.playerIds, turn: state.turn, leaderId: state.leaderId,
      board: state.board, candidates: state.candidates, myChips: state.chips[playerId] ?? 0, myBet: state.bets[playerId] ?? null,
      submitted: Object.fromEntries(state.playerIds.map(id => [id, state.bets[id] !== null])), history: state.history,
      omokLines: Object.fromEntries(state.playerIds.map(id => [id, omokLines(state.board, id)])),
      stones: Object.fromEntries(state.playerIds.map(id => [id, omokStoneCount(state.board, id)])),
      endReason: state.endReason, winnerId: state.winnerId, isDraw: state.isDraw, deadline: state.deadline,
    } satisfies BettingOmokView);
  },
  getResult(state): GameResult | null { return ended(state) ? { winnerId: state.winnerId, isDraw: state.isDraw } : null; },
};
