const log: string[] = [];
export const logTime = (s: string) => { log.push(new Date().toLocaleTimeString() + ' ' + s); if (log.length > 25) log.shift(); };
export const timeLog = () => log.slice();
