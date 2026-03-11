import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import * as path from "node:path";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AiRpaModule } from "./ai-rpa/ai-rpa.module";
import { AuthModule } from "./auth/auth.module";
import { ChatModule } from "./chat/chat.module";
import { CasesModule } from "./cases/cases.module";
import { ClientsModule } from "./clients/clients.module";
import { ChecklistsModule } from "./checklists/checklists.module";
import { CrmModule } from "./crm/crm.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { DeadlinesModule } from "./deadlines/deadlines.module";
import { FinanceModule } from "./finance/finance.module";
import { DocumentsModule } from "./documents/documents.module";
import { JurisModule } from "./juris/juris.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { SchedulerModule } from "./scheduler/scheduler.module";
import { TicketsModule } from "./tickets/tickets.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        path.resolve(process.cwd(), ".env"),
        path.resolve(process.cwd(), "..", "..", ".env"),
      ],
    }),
    AiRpaModule,
    AuthModule,
    ChatModule,
    ClientsModule,
    ChecklistsModule,
    CrmModule,
    DashboardModule,
    CasesModule,
    DeadlinesModule,
    FinanceModule,
    DocumentsModule,
    JurisModule,
    NotificationsModule,
    SchedulerModule,
    TicketsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
