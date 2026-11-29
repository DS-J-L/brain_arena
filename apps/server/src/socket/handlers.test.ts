import { describe, expect, it } from "vitest";
import type { Server, Socket } from "socket.io";
import { RoomManager } from "../rooms/roomManager.js";
import { registerHandlers } from "./handlers.js";

/** 소켓 하나에 걸린 이벤트 처리기를 직접 부른다. */
function connect(rooms: RoomManager, id = "socket-1") {
  const handlers: Record<string, (...args: unknown[]) => void> = {}, emitted: [string, unknown][] = [];
  const socket = { id, on: (event: string, fn: (...args: unknown[]) => void) => { handlers[event] = fn; }, join() {}, leave() {}, emit: (event: string, data: unknown) => { emitted.push([event, data]); } };
  const io = { to: () => ({ emit() {} }) };
  registerHandlers(io as unknown as Server, socket as unknown as Socket, rooms);
  return { handlers, emitted };
}

describe("socket handlers", () => {
  it("ack 없이 보낸 room:leave도 처리해 연습 방을 닫는다", () => {
    const rooms = new RoomManager(), { handlers } = connect(rooms);
    let created: { data: { room: { code: string }; playerId: string } } | undefined;
    handlers["practice:create"]({ nickname: "테스터", gameType: "BETTING_OMOK" }, (res: typeof created) => { created = res; });
    const { room: { code }, playerId } = created!.data;
    handlers["room:leave"]({ roomCode: code, playerId });
    expect(() => rooms.require(code)).toThrow("존재하지 않는 방");
  });

  it("ack 없이 보낸 요청이 실패하면 room:error로 알린다", () => {
    const rooms = new RoomManager(), { handlers, emitted } = connect(rooms);
    handlers["room:ready"]({ roomCode: "NOROOM", playerId: "x" });
    expect(emitted).toContainEqual(["room:error", "존재하지 않는 방입니다."]);
  });
});
