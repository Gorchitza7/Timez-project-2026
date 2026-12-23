import { emitKeypressEvents, type Key } from "node:readline";

/** Только TTY. Ни пароль, ни маскирующие символы не выводятся. */
export function readHiddenPassword(
  prompt: string,
  input: NodeJS.ReadStream = process.stdin,
  output: NodeJS.WriteStream = process.stdout,
): Promise<string> {
  if (!input.isTTY || !output.isTTY)
    return Promise.reject(new Error("Нужен интерактивный терминал."));
  return new Promise((resolve, reject) => {
    const wasRaw = input.isRaw;
    const wasPaused = input.isPaused();
    let value = "";
    const finish = (error?: Error) => {
      input.off("keypress", onKey);
      input.off("end", onEnd);
      input.off("error", onError);
      process.off("SIGTERM", onEnd);
      process.off("SIGINT", onEnd);
      input.setRawMode(wasRaw);
      if (wasPaused) input.pause();
      output.write("\n");
      if (error) reject(error);
      else resolve(value);
      value = "";
    };
    const onEnd = () => finish(new Error("Ввод отменён."));
    const onError = () => finish(new Error("Ошибка ввода."));
    const onKey = (text: string | undefined, key: Key) => {
      if (key.ctrl && (key.name === "c" || key.name === "d")) return onEnd();
      if (key.name === "return" || key.name === "enter") return finish();
      if (key.name === "backspace") {
        value = Array.from(value).slice(0, -1).join("");
        return;
      }
      if (!text || key.ctrl || key.meta || /[\u0000-\u001f\u007f]/.test(text))
        return;
      value += text;
      if (Buffer.byteLength(value, "utf8") > 72)
        finish(new Error("Пароль длиннее 72 байт UTF-8."));
    };
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.on("keypress", onKey);
    input.once("end", onEnd);
    input.once("error", onError);
    process.once("SIGTERM", onEnd);
    process.once("SIGINT", onEnd);
    output.write(prompt);
    input.resume();
  });
}
