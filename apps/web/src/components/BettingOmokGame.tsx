import { useEffect, useState, type KeyboardEvent } from "react";
import {
  OMOK_INCOME, OMOK_SIZE, omokBetError, omokCarry, omokCell, omokCellName, omokCol, omokPickCount, omokRow, omokSum,
  type BettingOmokTurn, type BettingOmokView, type OmokBoard,
} from "@brain-arena/shared";
import { GameIcon } from "./GameIcon";

const S = 30, M = 26, VIEW = S * (OMOK_SIZE - 1) + M * 2;
const STARS = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].map(([r, c]) => omokCell(r, c));
const at = (cell: number) => ({ cx: M + omokCol(cell) * S, cy: M + omokRow(cell) * S });
const onKey = (handler: () => void) => (event: KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); handler(); } };
/** 0번 자리가 흑, 1번 자리가 백. 두 사람 화면에서 같다. */
export const omokSeat = (playerIds: string[], id: string) => playerIds.indexOf(id) === 0 ? "black" : "white";
export const omokColorName = (playerIds: string[], id: string) => omokSeat(playerIds, id) === "black" ? "흑" : "백";

export interface OmokBoardProps {
  playerIds: string[];
  board: OmokBoard;
  /** 주인 없는 중립 돌(1번부터) */
  candidates?: number[];
  /** 지난 턴에 놓인 돌 표시 */
  recent?: number[];
  lines?: number[][];
  /** 누를 수 있는 빈칸 */
  onCell?: (cell: number) => void;
  /** 보여 줄 영역 [위, 왼쪽, 아래, 오른쪽] 줄 번호. 설명서용 */
  crop?: [number, number, number, number];
  label: string;
}

/** 15×15 오목판. 돌은 선이 만나는 점에 놓인다. */
export function OmokBoardView({ playerIds, board, candidates = [], recent = [], lines = [], onCell, crop, label }: OmokBoardProps) {
  const box = crop ? [M + crop[1] * S - S * .7, M + crop[0] * S - S * .7, (crop[3] - crop[1]) * S + S * 1.4, (crop[2] - crop[0]) * S + S * 1.4] : [0, 0, VIEW, VIEW];
  const ticks = Array.from({ length: OMOK_SIZE }, (_, i) => i);
  return <svg className={`bo-board${crop ? " cropped" : ""}`} viewBox={box.join(" ")} role="group" aria-label={label}>
    <rect className="bo-wood" x={box[0]} y={box[1]} width={box[2]} height={box[3]} rx={crop ? 8 : 12}/>
    {ticks.map(i => <g key={i} className="bo-grid">
      <line x1={M} x2={M + S * (OMOK_SIZE - 1)} y1={M + i * S} y2={M + i * S}/>
      <line y1={M} y2={M + S * (OMOK_SIZE - 1)} x1={M + i * S} x2={M + i * S}/>
    </g>)}
    {!crop && ticks.map(i => <g key={`t${i}`} className="bo-coord" aria-hidden="true">
      <text x={M + i * S} y={M - 14}>{String.fromCharCode(65 + i)}</text>
      <text x={M - 15} y={M + i * S + 3.5}>{i + 1}</text>
    </g>)}
    {STARS.map(cell => <circle key={cell} className="bo-star" {...at(cell)} r={3}/>)}
    {onCell && board.map((owner, cell) => owner === null && !candidates.includes(cell) && <g key={`h${cell}`} className="bo-hit" role="button" tabIndex={0}
      aria-label={`${omokCellName(cell)} 고르기`} onClick={() => onCell(cell)} onKeyDown={onKey(() => onCell(cell))}>
      <rect x={at(cell).cx - S / 2} y={at(cell).cy - S / 2} width={S} height={S}/><circle {...at(cell)} r={S * .42}/>
    </g>)}
    {board.map((owner, cell) => owner && <g key={cell} className={`bo-stone ${omokSeat(playerIds, owner)}`} pointerEvents="none">
      <circle {...at(cell)} r={S * .44}/>{recent.includes(cell) && <circle className="bo-recent" {...at(cell)} r={4}/>}
    </g>)}
    {candidates.map((cell, i) => <g key={`c${cell}`} className={`bo-candidate${onCell ? " removable" : ""}`}
      {...(onCell ? { role: "button", tabIndex: 0, "aria-label": `${i + 1}번 돌 ${omokCellName(cell)} 취소`, onClick: () => onCell(cell), onKeyDown: onKey(() => onCell(cell)) } : {})}>
      <circle {...at(cell)} r={S * .44}/><text x={at(cell).cx} y={at(cell).cy + 4.5}>{i + 1}</text>
    </g>)}
    {lines.map(line => <g key={line.join("-")} className="bo-line">
      {["edge", "glow"].map(kind => <line key={kind} className={kind} x1={at(line[0]).cx} y1={at(line[0]).cy} x2={at(line.at(-1)!).cx} y2={at(line.at(-1)!).cy}/>)}
    </g>)}
  </svg>;
}

/** 공개된 한 턴의 베팅표. 동점이면 후공이 가져간다. */
export function OmokRevealTable({ turn, playerIds, playerId, nameOf }: { turn: BettingOmokTurn; playerIds: string[]; playerId: string; nameOf: (id: string) => string }) {
  const me = playerIds.includes(playerId) ? playerId : playerIds[0], rival = playerIds.find(id => id !== me)!;
  return <table className="bo-reveal">
    <thead><tr><th>돌</th><th>{me === playerId ? "나" : nameOf(me)}</th><th>{nameOf(rival)}</th><th>획득</th></tr></thead>
    <tbody>{turn.cells.map((cell, i) => {
      const winner = turn.winners[i], tie = turn.bets[me][i] === turn.bets[rival][i];
      return <tr key={cell} className={winner === me ? "won" : "lost"}>
        <td><b className="bo-num">{i + 1}</b>{omokCellName(cell)}</td>
        <td className={turn.bets[me][i] > turn.bets[rival][i] ? "high" : ""}>{turn.bets[me][i]}{turn.autoIds.includes(me) && <small> 자동</small>}</td>
        <td className={turn.bets[rival][i] > turn.bets[me][i] ? "high" : ""}>{turn.bets[rival][i]}{turn.autoIds.includes(rival) && <small> 자동</small>}</td>
        <td><span className={`bo-dot ${omokSeat(playerIds, winner)}`} aria-hidden="true"/>{winner === playerId ? "나" : nameOf(winner)}{tie && <small> 동점·후공</small>}</td>
      </tr>;
    })}</tbody>
  </table>;
}

function Stepper({ value, onChange, label, max }: { value: number; onChange: (value: number) => void; label: string; max: number }) {
  return <div className="bo-stepper">
    <button type="button" className="secondary" aria-label={`${label} 1개 빼기`} disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
    <input type="number" inputMode="numeric" min={1} max={max} value={value} aria-label={`${label} 칩`}
      onChange={event => onChange(Math.max(0, Math.floor(Number(event.target.value) || 0)))}/>
    <button type="button" className="secondary" aria-label={`${label} 1개 더하기`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
  </div>;
}

export function BettingOmokGame({ game, playerId, nameOf, emit, remaining }: { game: BettingOmokView; playerId: string; nameOf: (id: string) => string; emit: (event: string, payload?: object) => void; remaining: number }) {
  const [picks, setPicks] = useState<number[]>([]), [amounts, setAmounts] = useState<number[]>([]);
  useEffect(() => { setPicks([]); setAmounts(game.candidates.map(() => 1)); }, [game.turn, game.phase, game.candidates.length]);
  const act = (type: string, extra: object) => emit("game:action", { type, payload: { turn: game.turn, ...extra } });

  const ended = !!game.winnerId || game.isDraw, leading = game.leaderId === playerId;
  const rivalId = game.playerIds.find(id => id !== playerId) ?? "", followerId = game.playerIds.find(id => id !== game.leaderId) ?? "";
  const need = omokPickCount(game.board);
  const picking = game.phase === "PICK" && leading && !ended;
  const betting = game.phase === "BET" && !game.submitted[playerId] && !ended;
  const bet = game.myBet ?? amounts, spent = omokSum(bet), error = betting ? omokBetError(amounts, game.candidates.length, game.myChips) : null;
  const carry = omokCarry(game.myChips, spent), last = game.history.at(-1);
  const reveal = game.phase === "REVEAL" ? last : undefined;

  const toggle = (cell: number) => setPicks(current => current.includes(cell) ? current.filter(c => c !== cell) : current.length < need ? [...current, cell] : current);
  const setAmount = (index: number, value: number) => setAmounts(current => current.map((v, i) => i === index ? value : v));

  const steps = ["위치 선택", "비공개 베팅", "공개"], step = game.phase === "PICK" ? 0 : game.phase === "BET" ? 1 : 2;
  const clock = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
  const flag = (id: string) => game.phase === "PICK" ? (id === game.leaderId ? "위치 고르는 중" : "대기") : game.phase === "BET" ? (game.submitted[id] ? "베팅 확정" : "베팅 중") : "공개";
  const shownCandidates = picking ? picks : game.phase === "REVEAL" ? [] : game.candidates;
  const recent = last?.cells ?? [];

  return <div className="atlas-game omok-game">
    <header className="atlas-title"><GameIcon type="BETTING_OMOK"/><div><small>2인전</small><h2>베팅오목</h2></div></header>

    <div className="atlas-roundbar">
      <div className="atlas-round"><strong>{game.turn}턴</strong><span>· 선공 {leading ? "나" : nameOf(game.leaderId)}</span></div>
      <ol className="atlas-steps" aria-label="진행 단계">{steps.map((label, i) => <li key={label} className={i < step ? "done" : i === step ? "active" : ""} aria-current={i === step ? "step" : undefined}>{label}</li>)}</ol>
      <div className={`atlas-timer${remaining <= 5 && game.phase !== "REVEAL" ? " urgent" : ""}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/></svg>{clock}</div>
    </div>

    <ol className="atlas-players omok-players" aria-label="플레이어">{game.playerIds.map(id => <li key={id} className={`${id === playerId ? "is-me" : ""}${game.phase === "BET" && game.submitted[id] ? " is-done" : ""}`}>
      <span className={`bo-dot ${omokSeat(game.playerIds, id)}`} aria-hidden="true"/>
      <span className="atlas-player-name">{id === playerId ? `${nameOf(id)} (나)` : nameOf(id)}<em>{id === game.leaderId ? "선공" : "후공"}</em></span>
      <span className="atlas-player-score"><strong>{game.stones[id] ?? 0}</strong>돌</span>
      <b className="atlas-flag">{flag(id)}</b>
    </li>)}</ol>

    <div className="omok-layout">
      <div className="omok-board-wrap">
        <OmokBoardView playerIds={game.playerIds} board={game.board} candidates={shownCandidates} recent={recent} lines={Object.values(game.omokLines).flat()}
          onCell={picking ? toggle : undefined} label="베팅오목 판"/>
        <p className="omok-status">{picking ? `빈 교차점을 눌러 ${need}곳을 고르세요 · 고른 순서가 돌 번호입니다` : "점이 찍힌 돌이 직전 턴에 놓인 돌입니다"}</p>
      </div>

      <section className="atlas-panel omok-panel">
        <header className="atlas-panel-head">
          <h3>{game.phase === "PICK" ? "위치 선택" : game.phase === "BET" ? "비공개 베팅" : `${game.turn}턴 결과`}</h3>
          <small className="omok-mychips">내 칩 <b>{game.myChips}</b>개 <span>· 상대 칩 비공개</span></small>
        </header>

        {game.phase === "PICK" && (picking ? <>
          <div className="atlas-forecast" role="status"><strong>빈자리 {need}곳을 고르세요 ({picks.length}/{need})</strong><small>선공은 동점에서 집니다. 내가 더 원하는 자리를 고르세요. 다시 누르면 취소됩니다.</small></div>
          <ol className="omok-picks">{Array.from({ length: need }, (_, i) => <li key={i} className={picks[i] !== undefined ? "set" : ""}><b className="bo-num">{i + 1}</b>{picks[i] !== undefined ? omokCellName(picks[i]) : "—"}</li>)}</ol>
          <div className="omok-actions">
            <button className="primary" disabled={picks.length !== need} onClick={() => act("PICK", { cells: picks })}>위치 확정</button>
            <button className="text-button" disabled={!picks.length} onClick={() => setPicks([])}>다시 고르기</button>
          </div>
        </> : <div className="atlas-forecast" role="status"><strong>{nameOf(game.leaderId)} 님이 돌 놓을 자리를 고르는 중</strong><small>이번 턴 나는 후공이라 베팅이 같으면 내가 돌을 가져갑니다.</small></div>)}

        {game.phase === "BET" && <>
          <div className="omok-bets">{game.candidates.map((cell, i) => <div key={cell} className="omok-bet-row">
            <span><b className="bo-num">{i + 1}</b>{omokCellName(cell)}</span>
            {betting ? <Stepper value={amounts[i] ?? 1} max={game.myChips - (game.candidates.length - 1)} label={`${i + 1}번 돌`} onChange={value => setAmount(i, value)}/> : <strong>{bet[i]}칩</strong>}
          </div>)}</div>
          <dl className="omok-tally">
            <div><dt>보유</dt><dd>{game.myChips}</dd></div>
            <div><dt>베팅 합계</dt><dd className={spent > game.myChips ? "over" : ""}>{spent}</dd></div>
            <div><dt>남는 칩</dt><dd>{Math.max(0, game.myChips - spent)}</dd></div>
            <div><dt>예상 이월</dt><dd>{carry}<small> → 다음 턴 {carry + OMOK_INCOME}</small></dd></div>
          </dl>
          {betting ? <div className="omok-actions">
            <div className="atlas-forecast" role="status"><strong className={error ? "danger" : ""}>{error ?? "확정하면 바꿀 수 없습니다"}</strong><small>동점이면 후공({followerId === playerId ? "나" : nameOf(followerId)})이 가져갑니다 · 건 칩은 돌을 못 가져가도 사라집니다</small></div>
            <button className="primary" disabled={!!error} onClick={() => act("BET", { amounts })}>베팅 확정</button>
          </div> : <div className="atlas-forecast" role="status"><strong>베팅을 확정했습니다</strong><small>{game.submitted[rivalId] ? "곧 공개됩니다" : `${nameOf(rivalId)} 님의 확정을 기다리는 중`}</small></div>}
        </>}

        {reveal && <>
          <OmokRevealTable turn={reveal} playerIds={game.playerIds} playerId={playerId} nameOf={nameOf}/>
          <p className="omok-carry">이번 턴 {spent}칩 사용 · 남은 {Math.max(0, game.myChips - spent)}칩의 절반 <b>{carry}</b>칩 이월 → 다음 턴 <b>{carry + OMOK_INCOME}</b>칩</p>
        </>}
      </section>
    </div>

    <details className="atlas-guide">
      <summary>진행 안내</summary>
      <ul>
        <li>선공이 빈자리 3곳을 고르면, 두 사람이 1·2·3번 돌에 몰래 칩을 겁니다. 돌마다 1개 이상 걸어야 합니다.</li>
        <li>돌마다 더 많이 건 사람이 가져가고, 같으면 후공이 가져갑니다. 건 칩은 모두 사라집니다.</li>
        <li>남은 칩의 절반(버림)이 다음 턴으로 넘어가고, 매 턴 10개를 새로 받습니다. 선공과 후공은 매 턴 바뀝니다.</li>
        <li>내 돌로 가로·세로·대각선 5개를 먼저 이으면 이깁니다.</li>
      </ul>
    </details>
  </div>;
}

const REASONS: Record<NonNullable<BettingOmokView["endReason"]>, string> = {
  OMOK: "먼저 오목을 완성했습니다.",
  MORE_OMOK: "같은 턴에 둘 다 오목을 만들어 오목이 더 많은 쪽이 이겼습니다.",
  MORE_STONES: "오목 수가 같아 판 위의 돌이 더 많은 쪽이 이겼습니다.",
  TIE: "오목 수와 돌 수가 모두 같아 무승부입니다.",
  BOARD_FULL: "판이 가득 찼지만 아무도 오목을 만들지 못해 무승부입니다.",
};
export const omokEndReason = (game: BettingOmokView) => game.endReason ? REASONS[game.endReason] : "상대가 기권하거나 연결이 끊겨 게임이 끝났습니다.";

export function BettingOmokReview({ game, playerId, nameOf }: { game: BettingOmokView; playerId: string; nameOf: (id: string) => string }) {
  return <section className="match-review omok-review">
    <div className="review-heading"><div><p className="eyebrow">FINAL BOARD</p><h2>최종 판</h2></div><p>{omokEndReason(game)} 모두 {game.history.length}턴을 두었고, 형광 선이 오목입니다.</p></div>
    <div className="omok-review-body">
      <OmokBoardView playerIds={game.playerIds} board={game.board} lines={Object.values(game.omokLines).flat()} recent={game.history.at(-1)?.cells} label="최종 판"/>
      <ol className="omok-review-scores">{game.playerIds.map(id => <li key={id} className={id === game.winnerId ? "win" : ""}>
        <span className={`bo-dot ${omokSeat(game.playerIds, id)}`} aria-hidden="true"/><b>{id === playerId ? "나" : nameOf(id)}</b>
        <span>오목 {game.omokLines[id]?.length ?? 0}개 · 돌 {game.stones[id] ?? 0}개</span>
      </li>)}</ol>
    </div>
    {game.history.length > 0 && <details className="omok-history">
      <summary>턴별 베팅 기록 ({game.history.length}턴)</summary>
      {[...game.history].reverse().map(turn => <div key={turn.turn} className="omok-history-turn">
        <small>{turn.turn}턴 · 선공 {turn.leaderId === playerId ? "나" : nameOf(turn.leaderId)}{turn.autoPick ? " · 위치 자동" : ""}</small>
        <OmokRevealTable turn={turn} playerIds={game.playerIds} playerId={playerId} nameOf={nameOf}/>
      </div>)}
    </details>}
  </section>;
}
