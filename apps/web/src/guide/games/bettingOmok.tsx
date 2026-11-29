import { OMOK_INCOME, emptyOmokBoard, omokCarry, omokCell as cell, omokCellName, omokLines, type BettingOmokTurn, type OmokBoard } from "@brain-arena/shared";
import { OmokBoardView, OmokRevealTable } from "../../components/BettingOmokGame";
import type { GameGuide } from "../types";

// 예시에서 나는 흑, 상대는 백. 오목 판정은 실제 규칙 함수가 계산한다.
const IDS = ["me", "rival"];
const nameOf = (id: string) => id === "me" ? "나" : "상대";
const board = (mine: number[], theirs: number[]): OmokBoard => {
  const next = emptyOmokBoard();
  for (const c of mine) next[c] = "me";
  for (const c of theirs) next[c] = "rival";
  return next;
};
const CROP: [number, number, number, number] = [4, 4, 10, 10];

// ── 진행 중인 판과 이번 턴 중립 돌 3개
const MID_MINE = [cell(7, 7), cell(6, 8), cell(8, 6), cell(7, 9)], MID_THEIRS = [cell(6, 6), cell(8, 8), cell(7, 8), cell(5, 7)];
const MID = board(MID_MINE, MID_THEIRS), PICKS = [cell(5, 9), cell(9, 5), cell(7, 6)];
const PICK_LABEL = `흑과 백 돌이 4개씩 놓인 판. 이번 턴 선공이 ${PICKS.map(omokCellName).join("·")} 세 자리를 골라 회색 중립 돌 1·2·3번이 생겼다.`;

// ── 공개: 1번 동점 → 후공, 2번 선공 승, 3번 후공 승. 이번 턴 선공은 나.
const TURN: BettingOmokTurn = { turn: 5, leaderId: "me", cells: PICKS, bets: { me: [4, 3, 1], rival: [4, 1, 2] }, winners: ["rival", "me", "rival"], autoIds: [], autoPick: false };
const AFTER = (() => { const next = [...MID]; TURN.cells.forEach((c, i) => { next[c] = TURN.winners[i]; }); return next; })();
const REVEAL_LABEL = "공개 결과. 1번 돌은 둘 다 4개라 후공인 상대가, 2번은 3 대 1로 선공인 내가, 3번은 1 대 2로 상대가 가져갔다.";
function RevealFigure() {
  return <div className="guide-omok-stack">
    <OmokRevealTable turn={TURN} playerIds={IDS} playerId="me" nameOf={nameOf}/>
    <OmokBoardView playerIds={IDS} board={AFTER} recent={PICKS} crop={CROP} label="공개 뒤 판"/>
  </div>;
}

// ── 비공개 베팅 카드
function BetFigure() {
  return <div className="guide-omok-bets" aria-hidden="true">
    {[["나", [5, 3, 2], "확정"], ["상대", ["?", "?", "?"], "확정"]].map(([who, values, status]) => <div key={who as string}>
      <b>{who as string}<small>{status as string}</small></b>
      <ol>{(values as (number | string)[]).map((value, i) => <li key={i}><span className="bo-num">{i + 1}</span>{value}</li>)}</ol>
    </div>)}
    <p>둘 다 확정하면 동시에 공개</p>
  </div>;
}
const BET_LABEL = "나는 1·2·3번 돌에 5·3·2개를 걸고 확정했다. 상대의 베팅은 물음표로 가려져 있고, 확정 여부만 보인다.";

// ── 칩 이월
const CARRY = omokCarry(10, 7);
function CarryFigure() {
  return <ol className="guide-omok-carry" aria-hidden="true">
    <li><small>보유</small><b>10</b></li><li><small>베팅</small><b>−7</b></li><li><small>남은 칩</small><b>3</b></li>
    <li><small>절반·버림</small><b>{CARRY}</b></li><li><small>+ 지급</small><b>+{OMOK_INCOME}</b></li><li className="total"><small>다음 턴</small><b>{CARRY + OMOK_INCOME}</b></li>
  </ol>;
}
const CARRY_LABEL = `칩 10개 중 7개를 걸면 3개가 남고, 그 절반에서 소수점을 버린 ${CARRY}개가 넘어간다. 새로 받는 10개를 더해 다음 턴에는 ${CARRY + OMOK_INCOME}개를 쓴다.`;

// ── 오목
const WIN = board([cell(5, 5), cell(6, 6), cell(7, 7), cell(8, 8), cell(9, 9), cell(7, 5), cell(5, 8)], [cell(6, 5), cell(7, 6), cell(8, 7), cell(5, 6), cell(9, 7), cell(6, 9)]);
const WIN_LINES = omokLines(WIN, "me");
const WIN_LABEL = `흑이 ${omokCellName(cell(5, 5))}부터 ${omokCellName(cell(9, 9))}까지 대각선으로 5개를 이었다. 오목 ${WIN_LINES.length}개로 흑이 이긴다.`;

export const bettingOmokGuide: GameGuide = {
  overview: {
    figure: <OmokBoardView playerIds={IDS} board={MID} candidates={PICKS} crop={CROP} label={PICK_LABEL}/>, label: PICK_LABEL,
    goal: "선공이 고른 돌 세 개에 몰래 칩을 걸어 내 돌로 만들고, 내 돌로 먼저 오목을 완성합니다.",
    win: "내 돌 5개를 가로·세로·대각선으로 먼저 이으면 이깁니다. 같은 턴에 둘 다 완성하면 오목 수, 그다음 판 위 돌 수를 비교합니다.",
    essentials: [
      "매 턴 칩 10개를 받고, 선공이 빈자리 3곳을 고릅니다.",
      "두 사람이 세 돌에 몰래 칩을 겁니다. 돌마다 1개 이상, 같으면 후공이 가져갑니다.",
      "쓰고 남은 칩은 절반만 다음 턴으로 넘어갑니다.",
    ],
  },
  steps: [
    { title: "선공이 빈자리 3곳 고르기", body: "이번 턴 선공이 판의 빈자리 3곳을 고릅니다. 고른 자리에는 주인 없는 회색 돌이 1·2·3번으로 놓입니다. 선공과 후공은 매 턴 바뀝니다(30초).",
      figure: <OmokBoardView playerIds={IDS} board={MID} candidates={PICKS} crop={CROP} label={PICK_LABEL}/>, label: PICK_LABEL },
    { title: "세 돌에 몰래 베팅", body: "두 사람이 세 돌에 칩을 나눠 겁니다. 돌마다 1개 이상, 합계는 내 칩 이하입니다. 상대가 얼마를 걸었는지는 둘 다 확정할 때까지 보이지 않습니다(40초).",
      figure: <BetFigure/>, label: BET_LABEL },
    { title: "공개하고 돌 가져가기", body: "돌마다 더 많이 건 사람이 그 돌을 가져가 자기 색으로 바꿉니다. 같으면 후공이 가져갑니다. 건 칩은 돌을 가져가지 못해도 모두 사라집니다.",
      figure: <RevealFigure/>, label: REVEAL_LABEL },
    { title: "남은 칩은 절반만", body: "쓰고 남은 칩의 절반(소수점 버림)이 다음 턴으로 넘어가고, 매 턴 10개를 새로 받습니다. 아껴 두면 큰 승부에 몰아 걸 수 있지만 절반은 사라집니다.",
      figure: <CarryFigure/>, label: CARRY_LABEL },
    { title: "먼저 오목을 만들면 승리", body: "세 돌을 모두 반영한 뒤 오목을 확인합니다. 가로·세로·두 대각선 중 한 방향으로 내 돌 5개 이상이 이어지면 오목입니다.",
      figure: <OmokBoardView playerIds={IDS} board={WIN} lines={WIN_LINES} crop={CROP} label={WIN_LABEL}/>, label: WIN_LABEL },
  ],
  rules: [
    { title: "준비", items: [
      "두 사람이 15×15 오목판에서 겨루는 1대1 게임입니다.",
      "첫 선공은 무작위로 정하고, 첫 선공이 흑, 다른 사람이 백입니다. 돌 색은 끝까지 바뀌지 않고 선공·후공만 매 턴 바뀝니다.",
      "첫 턴에 각자 칩 10개를 받고, 이후에도 매 턴 시작에 10개씩 더 받습니다.",
    ] },
    { title: "보이는 정보", items: [
      "내 칩 개수는 나만 봅니다. 상대의 보유·미사용·이월 칩은 보이지 않습니다.",
      "판, 선공과 후공, 이번 턴 돌 위치, 상대의 베팅 확정 여부는 둘 다 봅니다.",
      "이번 턴 베팅은 두 사람이 모두 확정한 뒤 동시에 공개합니다. 먼저 확정해도 상대에게 보이지 않습니다.",
      "공개된 베팅 기록과 지급량으로 상대 칩을 계산하는 것은 가능합니다.",
    ] },
    { title: "한 턴의 진행", example: { title: "1번 돌 4 : 4", body: "선공과 후공이 똑같이 4개를 걸면 후공이 가져갑니다. 2번 돌에 선공 3개, 후공 1개라면 선공이 가져갑니다.", figure: <RevealFigure/>, label: REVEAL_LABEL }, items: [
      "선공이 서로 다른 빈자리 3곳을 고릅니다. 이미 돌이 있는 자리는 고를 수 없고, 확정한 뒤에는 바꿀 수 없습니다. 30초 안에 고르지 못하면 기존 돌 근처의 빈자리가 무작위로 정해집니다.",
      "두 사람은 1·2·3번 돌에 칩을 정수로 나눠 겁니다. 돌마다 반드시 1개 이상이므로 한 턴에 최소 3개를 씁니다. 합계는 내 칩을 넘을 수 없고, 확정한 뒤에는 바꿀 수 없습니다.",
      "40초 안에 확정하지 못하면 돌마다 1개씩 자동으로 겁니다.",
      "공개 후 돌마다 더 많이 건 사람이 가져가고, 같으면 그 턴의 후공이 가져갑니다. 가져간 돌은 그 자리에서 내 색이 되며 다시 옮기거나 베팅할 수 없습니다.",
      "건 칩은 돌을 가져갔든 아니든 모두 사라집니다. 상대에게 넘어가지 않습니다.",
    ] },
    { title: "칩 이월", example: { title: "10개 중 7개를 걸면", body: `3개가 남고, 절반에서 버림한 ${CARRY}개가 넘어가 다음 턴에는 ${CARRY + OMOK_INCOME}개를 씁니다.`, figure: <CarryFigure/>, label: CARRY_LABEL }, items: [
      "턴이 끝나면 쓰지 않은 칩의 절반(소수점 버림)만 다음 턴으로 넘어갑니다.",
      "다음 턴 시작에 넘어온 칩에 새로 받는 10개를 더합니다.",
    ] },
    { title: "승리 판정", items: [
      "세 돌을 모두 반영한 뒤 두 사람의 오목을 함께 확인합니다.",
      "가로, 세로, 오른쪽 아래 대각선, 왼쪽 아래 대각선으로 같은 색 돌이 5개 이상 이어지면 오목입니다. 삼삼·사사 같은 금수는 없습니다.",
      "한 방향으로 끊기지 않고 이어진 돌은 오목 1개입니다. 6개가 이어져도 1개이고, 가로와 세로가 교차하면 2개입니다.",
      "한 사람만 오목을 만들었다면 그 사람이 이깁니다.",
      "같은 턴에 둘 다 만들었다면 오목이 많은 쪽, 그것도 같으면 판 위에 내 돌이 많은 쪽이 이깁니다. 그것도 같으면 무승부입니다.",
      "빈자리가 3곳보다 적으면 남은 자리만 씁니다. 판이 가득 찰 때까지 아무도 오목을 못 만들면 무승부입니다.",
    ] },
  ],
};
