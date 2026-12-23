import { NextResponse } from "next/server";
import { allowedHost, fetchFile, extFromDisposition } from "@/lib/fetchfile";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** /api/file?u=원래주소&n=파일이름&d=공고상세주소 */
export async function GET(req) {
  const q = req.nextUrl.searchParams;
  const raw = q.get("u") || "";
  const name = (q.get("n") || "첨부파일").replace(/[\\/:*?"<>|]/g, "_");
  let detail='https://www.g2b.go.kr';
  try{const proposed=new URL(q.get('d'));if(['https:','http:'].includes(proposed.protocol)&&allowedHost(proposed.hostname))detail=proposed.href;}catch{}

  let host = "";
  try {const target=new URL(raw.replace(/\s+/g,''));if(!['http:','https:'].includes(target.protocol))throw new Error();host=target.hostname;} catch { return NextResponse.json({error:'첨부파일 주소를 확인해 주세요.'},{status:400}); }
  if (!allowedHost(host)) return NextResponse.json({error:'허용되지 않은 첨부파일 주소입니다.'},{status:400});

  const res = await fetchFile(raw);
  if (!res) return NextResponse.redirect(detail);

  let filename = name;
  if (!/\.[a-z0-9]{2,5}$/i.test(filename)) {
    const ext = extFromDisposition(res.headers.get("content-disposition"));
    if (ext) filename += "." + ext;
  }
  const headers = new Headers();
  headers.set("Content-Type", res.headers.get("content-type") || "application/octet-stream");
  headers.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  const len = res.headers.get("content-length");
  if (len) headers.set("Content-Length", len);
  headers.set("Cache-Control", "private, max-age=3600");
  return new Response(res.body, { status: 200, headers });
}
