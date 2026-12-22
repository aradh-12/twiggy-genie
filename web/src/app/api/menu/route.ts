import { menuResponse } from "../../../lib/menu";

export function GET(request: Request) {
  return menuResponse(request);
}
