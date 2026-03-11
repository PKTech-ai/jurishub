import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { TicketsService } from "./tickets.service";

@Controller("tickets")
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  async listTickets(
    @Query("status") status?: string,
    @Query("client_id") clientId?: string,
    @Query("assigned_user_id") assignedUserId?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.ticketsService.listTickets({
      status: status?.trim() || "",
      clientId: clientId ? Number(clientId) : undefined,
      assignedUserId: assignedUserId ? Number(assignedUserId) : undefined,
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post()
  async createTicket(@Body() payload: Record<string, unknown>) {
    return this.ticketsService.createTicket(payload);
  }

  @Get(":id")
  async getTicket(@Param("id") id: string) {
    return this.ticketsService.getTicket(Number(id));
  }

  @Put(":id")
  async updateTicket(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.ticketsService.updateTicket(Number(id), payload);
  }

  @Delete(":id")
  async deleteTicket(@Param("id") id: string) {
    return this.ticketsService.deleteTicket(Number(id));
  }
}
