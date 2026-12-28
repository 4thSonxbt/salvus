import { ImageResponse } from "next/og.js";
const r = new ImageResponse(new (globalThis.HTMLInputElement)(), {width:10,height:10});
console.log("constructed OK");
