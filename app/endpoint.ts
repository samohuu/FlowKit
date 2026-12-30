// Keep validation errors from handlers, but never expose a stack trace or SQL text.
export function endpoint(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    try {
      return await handler(request);
    } catch (error) {
      const code =
        error instanceof Error && "code" in error
          ? String(error.code)
          : "SERVER_ERROR";
      const busy =
        error instanceof Error &&
        "errcode" in error &&
        [5, 6].includes(Number(error.errcode));
      console.error(
        "[FlowKit]",
        request.method,
        new URL(request.url).pathname,
        code,
      );
      return Response.json(
        {
          message: busy
            ? "数据正在写入，请稍后重试。"
            : "服务暂时不可用，请刷新后重试。",
        },
        { status: busy ? 503 : 500 },
      );
    }
  };
}
