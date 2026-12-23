import { menuResponse } from "../../../lib/menu";

export async function GET(request: Request) {
  return await menuResponse(request);
}