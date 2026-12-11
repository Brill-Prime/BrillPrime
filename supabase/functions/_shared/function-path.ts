export function getFunctionPathSegments(request: Request, functionName: string): string[] {
  const segments = new URL(request.url).pathname.split('/').filter(Boolean);

  if (segments[0] === 'functions' && segments[1] === 'v1' && segments[2] === functionName) {
    return segments.slice(3);
  }

  if (segments[0] === functionName) {
    return segments.slice(1);
  }

  return segments;
}
