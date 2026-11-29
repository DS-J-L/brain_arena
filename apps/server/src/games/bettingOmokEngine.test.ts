import { describe, expect, it } from "vitest";
import { OMOK_CELLS, omokCarry, omokCell as cell, omokLines, emptyOmokBoard, type OmokBoard } from "@brain-arena/shared";
import { decidePracticeBot } from "../bots/practiceBot.js";
import { BETTING_OMOK_TIMES, advanceBettingOmokPhase, bettingOmokEngine, type BettingOmokState } from "./bettingOmokEngine.js";

/** a가 흑이자 첫 선공인 상태로 시작한다. */
const start = (): BettingOmokState => ({ ...bettingOmokEngine.createInitialState(["a", "b"]), playerIds: ["a", "b"], leaderId: "a" });
const pickAs = (state: BettingOmokState, id: string, cells: number[]) => bettingOmokEngine.applyAction(state, id, { type: "PICK", cells, turn: state.turn });
const betAs = (state: BettingOmokState, id: string, amounts: number[]) => bettingOmokEngine.applyAction(state, id, { type: "BET", amounts, turn: state.turn });
const row = (r: number, from: number, length: number) => Array.from({ length }, (_, i) => cell(r, from + i));
const put = (board: OmokBoard, owner: string, cells: number[]) => { for (const c of cells) board[c] = owner; return board; };
const PICK = [cell(7, 7), cell(7, 8), cell(7, 9)];
const betting = () => pickAs(start(), "a", PICK);

describe("bettingOmokEngine", () => {
  it("첫 턴에 각자 칩 10개를 받고, 선공이 위치를 고르는 단계로 시작한다", () => {
    const state = start();
    expect(state.chips).toEqual({ a: 10, b: 10 });
    expect(state.phase).toBe("PICK");
    expect(state.board.every(owner => owner === null)).toBe(true);
  });

  it("선공만 서로 다른 빈자리 3곳을 고를 수 있다", () => {
    const state = start();
    expect(() => pickAs(state, "b", PICK)).toThrow();
    expect(() => pickAs(state, "a", [cell(0, 0), cell(0, 0), cell(0, 1)])).toThrow();
    expect(() => pickAs(state, "a", [cell(0, 0), cell(0, 1)])).toThrow();
    expect(() => pickAs(state, "a", [cell(0, 0), cell(0, 1), OMOK_CELLS])).toThrow();
    const occupied = { ...state, board: put(emptyOmokBoard(), "b", [cell(0, 0)]) };
    expect(() => pickAs(occupied, "a", [cell(0, 0), cell(0, 1), cell(0, 2)])).toThrow();
    const next = pickAs(state, "a", PICK);
    expect(next.phase).toBe("BET");
    expect(next.candidates).toEqual(PICK);
  });

  it("돌마다 1개 이상, 합계는 보유 칩 이하로만 걸 수 있고 확정 후에는 바꿀 수 없다", () => {
    const state = betting();
    expect(() => betAs(state, "a", [0, 5, 5])).toThrow("1개 이상");
    expect(() => betAs(state, "a", [4, 4, 3])).toThrow("넘게");
    expect(() => betAs(state, "a", [5, 5])).toThrow();
    expect(() => betAs(state, "a", [1.5, 1, 1])).toThrow();
    const next = betAs(state, "a", [4, 4, 2]);
    expect(() => betAs(next, "a", [1, 1, 1])).toThrow();
  });

  it("상대의 칩과 이번 턴 베팅은 둘 다 확정하기 전까지 보내지 않는다", () => {
    const state = betAs(betting(), "a", [6, 3, 1]);
    const view = bettingOmokEngine.getPlayerView(state, "b");
    expect(view.myBet).toBeNull();
    expect(view.submitted).toEqual({ a: true, b: false });
    expect(view.history).toEqual([]);
    expect(JSON.stringify(view)).not.toContain("6,3,1");
    expect(view).not.toHaveProperty("chips");
    expect(view).not.toHaveProperty("bets");
    expect(bettingOmokEngine.getPlayerView(state, "a").myBet).toEqual([6, 3, 1]);
  });

  it("더 많이 건 사람이 돌을 가져가고, 같으면 후공이 가져간다", () => {
    const state = betAs(betAs(betting(), "a", [4, 3, 1]), "b", [4, 1, 2]);
    expect(state.phase).toBe("REVEAL");
    expect(state.history[0].winners).toEqual(["b", "a", "b"]);
    expect(state.history[0].bets).toEqual({ a: [4, 3, 1], b: [4, 1, 2] });
    expect(state.board[PICK[0]]).toBe("b");
    expect(state.board[PICK[1]]).toBe("a");
    expect(state.board[PICK[2]]).toBe("b");
  });

  it("남은 칩의 절반(버림)을 넘기고 10개를 더 받으며, 선공과 후공이 바뀐다", () => {
    expect(omokCarry(10, 7)).toBe(1);
    expect(omokCarry(11, 3)).toBe(4);
    const revealed = betAs(betAs(betting(), "a", [3, 2, 2]), "b", [1, 1, 1]);
    const next = advanceBettingOmokPhase(revealed, revealed.deadline!);
    expect(next.turn).toBe(2);
    expect(next.phase).toBe("PICK");
    expect(next.leaderId).toBe("b");
    expect(next.chips).toEqual({ a: 11, b: 13 });
  });

  it("5개 이상 끊김 없이 이어지면 한 방향에 1개로 세고, 방향이 다르면 따로 센다", () => {
    expect(omokLines(put(emptyOmokBoard(), "a", row(3, 0, 4)), "a")).toHaveLength(0);
    expect(omokLines(put(emptyOmokBoard(), "a", row(3, 0, 6)), "a")).toHaveLength(1);
    expect(omokLines(put(emptyOmokBoard(), "a", [...row(3, 0, 5), ...row(3, 6, 5)]), "a")).toHaveLength(2);
    const cross = put(emptyOmokBoard(), "a", [...row(7, 3, 5), ...[5, 6, 8, 9].map(r => cell(r, 5))]);
    expect(omokLines(cross, "a")).toHaveLength(2);
    const diagonal = put(emptyOmokBoard(), "a", [0, 1, 2, 3, 4].map(i => cell(i, 14 - i)));
    expect(omokLines(diagonal, "a")).toHaveLength(1);
  });

  it("세 돌을 모두 반영한 뒤 한 사람만 오목이면 그 사람이 이긴다", () => {
    const state = { ...start(), board: put(emptyOmokBoard(), "a", row(0, 0, 4)) };
    const picked = pickAs(state, "a", [cell(0, 4), cell(10, 10), cell(11, 11)]);
    const done = betAs(betAs(picked, "a", [8, 1, 1]), "b", [1, 1, 1]);
    expect(done.winnerId).toBe("a");
    expect(done.endReason).toBe("OMOK");
    expect(done.deadline).toBeNull();
    expect(bettingOmokEngine.getResult(done)).toEqual({ winnerId: "a", isDraw: false });
  });

  it("같은 턴에 둘 다 오목이면 오목 수, 그다음 판 위 돌 수로 가리고, 모두 같으면 무승부", () => {
    const base = () => put(put(emptyOmokBoard(), "a", row(0, 0, 4)), "b", row(2, 0, 4));
    const finish = (board: OmokBoard) => {
      const picked = pickAs({ ...start(), board }, "a", [cell(0, 4), cell(2, 4), cell(14, 14)]);
      return betAs(betAs(picked, "a", [5, 1, 2]), "b", [1, 5, 1]);
    };
    const more = base(); put(more, "a", [1, 2, 3, 4].map(r => cell(r, 9)));
    const moreOmok = pickAs({ ...start(), board: more }, "a", [cell(0, 4), cell(2, 4), cell(0, 9)]);
    const a = betAs(betAs(moreOmok, "a", [5, 1, 2]), "b", [1, 5, 1]);
    expect([a.winnerId, a.endReason]).toEqual(["a", "MORE_OMOK"]);
    const stones = finish(base());
    expect([stones.winnerId, stones.endReason]).toEqual(["a", "MORE_STONES"]);
    const even = base(); put(even, "b", [cell(14, 0)]);
    const tie = finish(even);
    expect([tie.winnerId, tie.isDraw, tie.endReason]).toEqual([null, true, "TIE"]);
  });

  it("빈자리가 3곳보다 적으면 남은 자리만 고르고, 판이 차도 오목이 없으면 무승부", () => {
    // 두 칸씩 엇갈려 채우면 어느 방향으로도 3개를 넘지 않는다.
    const board: OmokBoard = emptyOmokBoard().map((_, i) => (Math.floor((i % 15) / 2) + Math.floor(i / 15)) % 2 ? "a" : "b");
    expect(omokLines(board, "a").length + omokLines(board, "b").length).toBe(0);
    board[cell(14, 13)] = null; board[cell(14, 14)] = null;
    const state = { ...start(), board };
    expect(() => pickAs(state, "a", [cell(14, 13), cell(14, 14), cell(0, 0)])).toThrow();
    const picked = pickAs(state, "a", [cell(14, 13), cell(14, 14)]);
    expect(() => betAs(picked, "a", [1, 1, 1])).toThrow();
    const done = betAs(betAs(picked, "a", [1, 1]), "b", [1, 1]);
    expect([done.winnerId, done.isDraw, done.endReason]).toEqual([null, true, "BOARD_FULL"]);
  });

  it("시간이 지나면 위치는 빈자리에서 자동으로, 베팅은 돌마다 1개씩 자동으로 처리한다", () => {
    const state = start();
    const picked = advanceBettingOmokPhase(state, state.deadline!);
    expect(picked.phase).toBe("BET");
    expect(picked.autoPick).toBe(true);
    expect(new Set(picked.candidates).size).toBe(3);
    const half = betAs(picked, "b", [5, 3, 2]);
    const revealed = advanceBettingOmokPhase(half, half.deadline!);
    expect(revealed.history[0].bets.a).toEqual([1, 1, 1]);
    expect(revealed.history[0].autoIds).toEqual(["a"]);
    expect(revealed.history[0].winners).toEqual(["b", "b", "b"]);
    expect(advanceBettingOmokPhase(revealed, revealed.deadline! - 1)).toBe(revealed);
  });

  it("지난 턴 번호로 온 행동은 받지 않는다", () => {
    const state = betting();
    expect(() => bettingOmokEngine.applyAction(state, "a", { type: "BET", amounts: [1, 1, 1], turn: state.turn + 1 })).toThrow();
    expect(BETTING_OMOK_TIMES.BET).toBeGreaterThan(0);
  });

  it("연습 봇끼리 두어도 규칙에 맞는 수만 내고 게임이 끝난다", () => {
    for (let game = 0; game < 5; game++) {
      let state = start(), guard = 0;
      while (!state.winnerId && !state.isDraw && guard++ < 1000) {
        if (state.phase === "REVEAL") { state = advanceBettingOmokPhase(state, state.deadline!); continue; }
        for (const id of state.playerIds) {
          const decision = decidePracticeBot(bettingOmokEngine.getPlayerView(state, id), id);
          if (!decision) continue;
          const payload = decision.payload as { cells?: number[]; amounts?: number[]; turn: number };
          state = bettingOmokEngine.applyAction(state, id, decision.type === "PICK" ? { type: "PICK", cells: payload.cells!, turn: payload.turn } : { type: "BET", amounts: payload.amounts!, turn: payload.turn });
          if (state.phase !== "BET") break;
        }
      }
      expect(state.winnerId || state.isDraw).toBeTruthy();
    }
  });
});
