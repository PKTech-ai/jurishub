import { Injectable } from "@nestjs/common";

@Injectable()
export class AppService {
  health(): { ok: boolean } {
    return { ok: true };
  }
}
