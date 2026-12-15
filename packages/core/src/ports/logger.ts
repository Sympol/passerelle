export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
}

export const consoleLogger: Logger = {
  info: (m) => console.log(`[passerelle] ${m}`),
  warn: (m) => console.warn(`[passerelle] ${m}`),
  error: (m) => console.error(`[passerelle] ${m}`),
};

export const silentLogger: Logger = { info() {}, warn() {}, error() {} };
