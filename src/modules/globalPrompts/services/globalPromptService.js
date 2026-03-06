/**
 * Global Prompt Service
 * Business logic for global (system-level) prompts and chatbot attachments
 */

const prismaManager = require('../../../config/prisma');
const logger = require('../../../utils/logger');

class GlobalPromptService {
  constructor() {
    this.prisma = null;
  }

  async initialize() {
    this.prisma = prismaManager.getClient();
  }

  async createGlobalPrompt(userId, data, isAdmin = false) {
    if (!this.prisma) await this.initialize();

    const { name, content, isActive = true, applyToAllChatbots = false, chatbotIds = [] } = data;

    // Validate chatbot ownership if attachments provided (admins can attach to any)
    const validChatbotIds = await this.validateChatbotIds(chatbotIds, userId, isAdmin);

    const created = await this.prisma.globalPrompt.create({
      data: {
        userId,
        name,
        content,
        isActive,
        applyToAllChatbots,
        chatbots: validChatbotIds.length
          ? {
              createMany: {
                data: validChatbotIds.map((chatbotId) => ({
                  chatbotId,
                  priority: 5,
                })),
                skipDuplicates: true,
              },
            }
          : undefined,
      },
      include: {
        chatbots: {
          select: { chatbotId: true, priority: true, createdAt: true },
          orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    return this.formatPrompt(created);
  }

  async getGlobalPromptById(promptId, userId, isAdmin = false) {
    if (!this.prisma) await this.initialize();

    const where = { id: promptId };
    if (!isAdmin) where.userId = userId;

    const prompt = await this.prisma.globalPrompt.findFirst({
      where,
      include: {
        chatbots: {
          select: { chatbotId: true, priority: true, createdAt: true },
          orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    return prompt ? this.formatPrompt(prompt) : null;
  }

  async listGlobalPrompts(userId, options = {}, isAdmin = false) {
    if (!this.prisma) await this.initialize();

    const { page = 1, limit = 50, search, isActive } = options;
    const skip = (page - 1) * limit;

    const where = {};
    if (!isAdmin) where.userId = userId;
    if (isActive !== undefined) where.isActive = isActive;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { content: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.globalPrompt.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ updatedAt: 'desc' }],
        include: {
          chatbots: {
            select: { chatbotId: true, priority: true, createdAt: true },
            orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
          },
        },
      }),
      this.prisma.globalPrompt.count({ where }),
    ]);

    return {
      globalPrompts: items.map((p) => this.formatPrompt(p)),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  async updateGlobalPrompt(promptId, userId, updateData, isAdmin = false) {
    if (!this.prisma) await this.initialize();

    const existing = await this.getGlobalPromptById(promptId, userId, isAdmin);
    if (!existing) return null;

    const { chatbotIds, ...rest } = updateData;

    let attachmentUpdate = undefined;
    if (chatbotIds !== undefined) {
      const validChatbotIds = await this.validateChatbotIds(chatbotIds, userId, isAdmin);
      attachmentUpdate = {
        chatbots: {
          deleteMany: {}, // remove all attachments, then recreate
          createMany: validChatbotIds.length
            ? {
                data: validChatbotIds.map((chatbotId) => ({
                  chatbotId,
                  priority: 5,
                })),
                skipDuplicates: true,
              }
            : undefined,
        },
      };
    }

    const updated = await this.prisma.globalPrompt.update({
      where: { id: promptId },
      data: {
        ...rest,
        ...(attachmentUpdate || {}),
      },
      include: {
        chatbots: {
          select: { chatbotId: true, priority: true, createdAt: true },
          orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    return this.formatPrompt(updated);
  }

  async deleteGlobalPrompt(promptId, userId, isAdmin = false) {
    if (!this.prisma) await this.initialize();

    const where = { id: promptId };
    if (!isAdmin) where.userId = userId;

    const existing = await this.prisma.globalPrompt.findFirst({ where, select: { id: true } });
    if (!existing) return false;

    await this.prisma.globalPrompt.delete({ where: { id: promptId } });
    return true;
  }

  formatPrompt(prompt) {
    return {
      id: prompt.id,
      userId: prompt.userId,
      name: prompt.name,
      content: prompt.content,
      isActive: prompt.isActive,
      applyToAllChatbots: prompt.applyToAllChatbots,
      chatbotIds: (prompt.chatbots || []).map((x) => x.chatbotId),
      attachments: (prompt.chatbots || []).map((x) => ({
        chatbotId: x.chatbotId,
        priority: x.priority,
        createdAt: x.createdAt,
      })),
      createdAt: prompt.createdAt,
      updatedAt: prompt.updatedAt,
    };
  }

  async validateChatbotIds(chatbotIds, userId, isAdmin) {
    if (!chatbotIds || !Array.isArray(chatbotIds) || chatbotIds.length === 0) {
      return [];
    }

    // de-duplicate
    const uniqueIds = Array.from(new Set(chatbotIds.filter(Boolean)));

    const where = { id: { in: uniqueIds } };
    if (!isAdmin) where.userId = userId;

    const chatbots = await this.prisma.chatbot.findMany({
      where,
      select: { id: true },
    });

    const found = new Set(chatbots.map((c) => c.id));
    const missing = uniqueIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      const error = new Error(`Invalid or unauthorized chatbot IDs: ${missing.join(', ')}`);
      error.statusCode = 400;
      throw error;
    }

    return uniqueIds;
  }
}

module.exports = new GlobalPromptService();

