import { PassThrough } from "node:stream";
import { expect, it, vi } from "vitest";
import { readHiddenPassword } from "../../scripts/admin-password-input";

function terminal() {
  const stream = new PassThrough();
  const input = Object.assign(stream, {
    isTTY: true,
    isRaw: false,
    setRawMode: vi.fn(),
  });
  const output = Object.assign(new PassThrough(), { isTTY: true });
  const write = vi.spyOn(output, "write");
  const read = () =>
    readHiddenPassword(
      "Пароль: ",
      input as unknown as NodeJS.ReadStream,
      output as unknown as NodeJS.WriteStream,
    );
  return { input, output, write, read };
}
it("скрывает пароль, поддерживает удаление Unicode и восстанавливает raw mode", async () => {
  const t = terminal();
  const pending = t.read();
  t.input.emit("keypress", "секрет😀", {});
  t.input.emit("keypress", undefined, { name: "backspace" });
  t.input.emit("keypress", undefined, { name: "return" });
  expect(await pending).toBe("секрет");
  expect(t.write.mock.calls.map(([text]) => text).join("")).toBe("Пароль: \n");
  expect(t.input.setRawMode.mock.calls).toEqual([[true], [false]]);
});
it.each(["c", "d"])(
  "Ctrl-%s отменяет ввод и возвращает терминал в исходный режим",
  async (name) => {
    const t = terminal();
    const pending = t.read();
    t.input.emit("keypress", undefined, { name, ctrl: true });
    await expect(pending).rejects.toThrow("Ввод отменён");
    expect(t.input.setRawMode).toHaveBeenLastCalledWith(false);
    expect(t.input.listenerCount("keypress")).toBe(0);
  },
);
it("не обрезает пароль свыше 72 байт, а отклоняет его", async () => {
  const t = terminal();
  const pending = t.read();
  t.input.emit("keypress", "я".repeat(37), {});
  await expect(pending).rejects.toThrow("72 байт");
  expect(t.write.mock.calls.map(([text]) => text).join("")).toBe("Пароль: \n");
});
it("не принимает пароль из pipe", async () => {
  const t = terminal();
  t.input.isTTY = false;
  await expect(t.read()).rejects.toThrow("интерактивный терминал");
  expect(t.input.setRawMode).not.toHaveBeenCalled();
});
