export const noRequest = 0

export const createRequestNumber = (latest: number): number => latest + 1

export const isLatest = (latest: number, request: number): boolean =>
  request === latest
