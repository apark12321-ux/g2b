import {NextResponse} from 'next/server';
import {collectPrespec} from '@/lib/prespec.mjs';
import {prespecStore} from '@/lib/prespec-store';
export const dynamic='force-dynamic';export const maxDuration=60;
export async function POST(){try{return NextResponse.json(await collectPrespec({store:prespecStore()}));}catch(error){return NextResponse.json({error:error.message},{status:503});}}
