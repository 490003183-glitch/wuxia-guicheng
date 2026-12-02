export const REPLAY_TIMEOUT_MS=10000;
export const timeoutMessage='自动演算超过 10 秒，结果未完成；修改已保留，需要优化程序。可重试并保留本次性能记录。';
export function deadlineCheck(start:number,budget=REPLAY_TIMEOUT_MS){if(performance.now()-start>=budget)throw Error(timeoutMessage);}
