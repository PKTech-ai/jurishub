import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { Request, Response } from "express";
import path from "node:path";
import { DocumentsService } from "./documents.service";

@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get("templates")
  templates() {
    return { templates: this.documents.listTemplates() };
  }

  @Post("draft")
  async draft(@Body() payload: Record<string, unknown>) {
    return this.documents.draftDocument(payload);
  }

  @Post("pdf")
  async pdf(@Body() payload: Record<string, unknown>, @Res() res: Response) {
    const html = String(payload.html || "").trim();
    if (!html) return res.status(400).json({ detail: "HTML vazio." });
    const docType = String(payload.doc_type || payload.docType || "documento");
    const pdfBytes = await this.documents.renderPdf(html);
    const filename = `jurishub-${docType.replace(/\\s+/g, "-").toLowerCase()}.pdf`;
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.contentType("application/pdf");
    res.send(pdfBytes);
  }

  @Get("files")
  async listFiles(
    @Query("q") q?: string,
    @Query("case_id") caseId?: string,
    @Query("client_id") clientId?: string,
    @Query("status") status?: string,
    @Query("signature_status") signatureStatus?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    return this.documents.listFiles({
      q: q?.trim() || "",
      caseId: caseId ? Number(caseId) : undefined,
      clientId: clientId ? Number(clientId) : undefined,
      status: status?.trim() || "",
      signatureStatus: signatureStatus?.trim() || "",
      page: Number(page || 1) || 1,
      pageSize: Number(pageSize || 24) || 24,
    });
  }

  @Get("files/:id")
  async getFile(@Param("id") id: string) {
    return this.documents.getFile(Number(id));
  }

  @Post("files/:id/signature/request")
  async requestSignature(
    @Param("id") id: string,
    @Body() payload: Record<string, unknown>,
    @Req() req: Request,
  ) {
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    return this.documents.requestSignature(Number(id), payload, baseUrl);
  }

  @UseInterceptors(FileInterceptor("file", { storage: memoryStorage() }))
  @Post("files")
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: Record<string, unknown>,
  ) {
    if (!file) {
      return { detail: "Arquivo obrigatorio." };
    }
    let buffer = file.buffer as Buffer | undefined;
    if (!buffer && file.path) {
      const fs = await import("node:fs/promises");
      buffer = await fs.readFile(file.path);
    }
    if (!buffer) {
      return { detail: "Arquivo invalido." };
    }
    return this.documents.uploadFile({
      fileBuffer: buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      title: body.title ? String(body.title) : undefined,
      version: body.version ? Number(body.version) : undefined,
      caseId: body.case_id ? Number(body.case_id) : undefined,
      clientId: body.client_id ? Number(body.client_id) : undefined,
      status: body.status ? String(body.status) : undefined,
      signatureStatus: body.signature_status ? String(body.signature_status) : undefined,
      tags: body.tags ? String(body.tags) : undefined,
    });
  }

  @Patch("files/:id")
  async updateFile(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.documents.updateFile(Number(id), payload);
  }

  @Get("files/:id/download")
  async downloadFile(@Param("id") id: string, @Res() res: Response) {
    const doc = await this.documents.getFile(Number(id));
    const filePath = path.resolve(process.cwd(), "uploads", doc.storedFilename);
    const fs = await import("node:fs/promises");
    try {
      await fs.stat(filePath);
    } catch {
      res.status(404).json({ detail: "Arquivo nao encontrado no disco." });
      return;
    }
    res.download(filePath, doc.originalFilename || "documento");
  }

  @Delete("files/:id")
  async deleteFile(@Param("id") id: string) {
    return this.documents.deleteFile(Number(id));
  }

  @Post("signature/callback")
  async signatureCallback(@Body() payload: Record<string, unknown>) {
    return this.documents.signatureCallback(payload);
  }

  @Get()
  async listDocuments(
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("page") page?: string,
    @Query("page_size") pageSize?: string,
  ) {
    const pageNum = Number(page || 1) || 1;
    const sizeNum = Number(pageSize || 25) || 25;
    return this.documents.listDocuments({
      search: search?.trim() || "",
      status: status?.trim() || "",
      page: pageNum,
      pageSize: sizeNum,
    });
  }

  @Post()
  async createDocument(@Body() payload: Record<string, unknown>) {
    return this.documents.createDocument(payload);
  }

  @Get(":id")
  async getDocument(@Param("id") id: string) {
    return this.documents.getDocument(Number(id));
  }

  @Put(":id")
  async updateDocument(@Param("id") id: string, @Body() payload: Record<string, unknown>) {
    return this.documents.updateDocument(Number(id), payload);
  }

  @Delete(":id")
  async deleteDocument(@Param("id") id: string) {
    return this.documents.deleteDocument(Number(id));
  }
}
