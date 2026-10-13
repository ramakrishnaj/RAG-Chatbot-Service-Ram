/**
 * Live Chat Service
 * Human agent handoff: customers can ask for a human mid-conversation and
 * staff members reply from the dashboard. While a conversation is handed off
 * (handoffStatus REQUESTED or ACTIVE) the AI does not respond.
 */

const { v4: uuidv4 } = require('uuid');

const prismaManager = require('../../../config/prisma');
const logger = require('../../../utils/logger');
const { NotFoundError, ValidationError } = require('../../../utils/errors');

// Phrases that mean "let me talk to a person"
const HANDOFF_PATTERNS = [
  /\b(talk|speak|chat|connect|transfer)\b.{0,30}\b(human|person|agent|representative|staff|someone real|team member|operator)\b/i,
  /\b(human agent|live agent|real person|real human|live person|live support|customer service rep(resentative)?)\b/i,
];

const NOTICES = {
  requested: "I'm connecting you with a member of our team. Please wait a moment, someone will reply here shortly.",
  accepted: (agentName) => `${agentName} has joined the chat.`,
  released: "You're now back with our virtual assistant. How else can I help?",
};

const HANDOFF_OPEN_STATUSES = ['REQUESTED', 'ACTIVE'];

class LiveChatService {
  // Resolved on use: this module is loaded by chatService, possibly before the DB connects
  get prisma() {
    return prismaManager.getClient();
  }

  /**
   * Does the customer message ask for a human?
   * @param {string} message
   * @returns {boolean}
   */
  detectHandoffIntent(message) {
    if (!message || typeof message !== 'string') return false;
    return HANDOFF_PATTERNS.some(pattern => pattern.test(message));
  }

  /**
   * Is the conversation currently handled (or waiting to be handled) by a human?
   */
  isHandedOff(conversation) {
    return HANDOFF_OPEN_STATUSES.includes(conversation?.handoffStatus);
  }

  /**
   * Save a system notice shown to both the customer and staff
   */
  async createNotice(conversationId, event, content) {
    return this.prisma.message.create({
      data: {
        id: uuidv4(),
        conversationId,
        sender: 'BOT',
        content,
        metadata: {
          type: 'handoff_notice',
          event,
          timestamp: new Date().toISOString(),
        },
      },
    });
  }

  /**
   * Customer asked for a human: mark the conversation as waiting for staff
   * @returns {Promise<{notice: object, handoffStatus: string}>}
   */
  async requestHandoff(conversationId) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, handoffStatus: true },
    });

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    if (this.isHandedOff(conversation)) {
      return { notice: null, handoffStatus: conversation.handoffStatus };
    }

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        handoffStatus: 'REQUESTED',
        handoffRequestedAt: new Date(),
        handoffAcceptedAt: null,
        assignedAgentId: null,
        assignedAgentName: null,
      },
    });

    const notice = await this.createNotice(conversationId, 'requested', NOTICES.requested);

    logger.info('Human handoff requested', { conversationId });

    return { notice, handoffStatus: 'REQUESTED' };
  }

  /**
   * Updates for the customer widget (public endpoint, so the session must match)
   * @param {string} chatbotId
   * @param {string} conversationId
   * @param {string} sessionId
   * @param {Date|null} after - only return messages created at or after this time (callers de-duplicate by id)
   */
  async getWidgetUpdates(chatbotId, conversationId, sessionId, after = null) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, chatbotId, sessionId },
      select: {
        id: true,
        status: true,
        handoffStatus: true,
        assignedAgentName: true,
      },
    });

    if (!conversation) {
      throw new NotFoundError('Conversation not found');
    }

    // Only staff messages and handoff notices: the widget already shows its own and the AI's
    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        ...(after ? { createdAt: { gte: after } } : {}),
        OR: [
          { sender: 'AGENT' },
          { sender: 'BOT', metadata: { path: ['type'], equals: 'handoff_notice' } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    return {
      conversationId: conversation.id,
      status: conversation.status,
      handoffStatus: conversation.handoffStatus,
      agentName: conversation.assignedAgentName,
      messages: messages.map(msg => this.formatMessage(msg)),
    };
  }

  // ---------------------------------------------------------------------------
  // Staff (dashboard) operations
  // ---------------------------------------------------------------------------

  /**
   * Chatbots with live conversation counts
   */
  async getChatbotSummaries(userId, isAdmin = false) {
    const chatbots = await this.prisma.chatbot.findMany({
      where: isAdmin ? {} : { userId },
      select: { id: true, title: true, agentName: true, userId: true, isActive: true, isPublished: true },
      orderBy: { createdAt: 'desc' },
    });

    if (chatbots.length === 0) {
      return { chatbots: [], totals: { waiting: 0, withAgent: 0, live: 0 } };
    }

    const counts = await this.prisma.conversation.groupBy({
      by: ['chatbotId', 'handoffStatus'],
      where: {
        chatbotId: { in: chatbots.map(c => c.id) },
        status: 'ACTIVE',
      },
      _count: { _all: true },
    });

    const totals = { waiting: 0, withAgent: 0, live: 0 };
    const byChatbot = {};
    for (const row of counts) {
      const entry = byChatbot[row.chatbotId] || (byChatbot[row.chatbotId] = { waiting: 0, withAgent: 0, live: 0 });
      const count = row._count._all;
      entry.live += count;
      totals.live += count;
      if (row.handoffStatus === 'REQUESTED') {
        entry.waiting += count;
        totals.waiting += count;
      } else if (row.handoffStatus === 'ACTIVE') {
        entry.withAgent += count;
        totals.withAgent += count;
      }
    }

    return {
      chatbots: chatbots.map(chatbot => ({
        ...chatbot,
        counts: byChatbot[chatbot.id] || { waiting: 0, withAgent: 0, live: 0 },
      })),
      totals,
    };
  }

  /**
   * Live conversations for one chatbot
   * @param {object} options - { filter: 'handoff' | 'live' | 'ended', limit }
   */
  async listConversations(chatbotId, userId, isAdmin = false, options = {}) {
    const { filter = 'live', limit = 50 } = options;

    const chatbot = await this.prisma.chatbot.findFirst({
      where: isAdmin ? { id: chatbotId } : { id: chatbotId, userId },
      select: { id: true },
    });

    if (!chatbot) {
      throw new NotFoundError('Chatbot not found');
    }

    const where = { chatbotId };
    if (filter === 'handoff') {
      where.status = 'ACTIVE';
      where.handoffStatus = { in: HANDOFF_OPEN_STATUSES };
    } else if (filter === 'ended') {
      where.status = { not: 'ACTIVE' };
    } else {
      where.status = 'ACTIVE';
    }

    const conversations = await this.prisma.conversation.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: Math.min(parseInt(limit, 10) || 50, 100),
      select: {
        id: true,
        status: true,
        handoffStatus: true,
        handoffRequestedAt: true,
        assignedAgentName: true,
        startedAt: true,
        updatedAt: true,
        visitorInfo: true,
        _count: { select: { messages: true } },
        messages: {
          where: { content: { not: '' } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { sender: true, content: true, createdAt: true },
        },
      },
    });

    // Waiting customers first, then chats with an agent, then the rest
    const rank = { REQUESTED: 0, ACTIVE: 1, NONE: 2 };
    conversations.sort((a, b) =>
      (rank[a.handoffStatus] - rank[b.handoffStatus]) || (b.updatedAt - a.updatedAt)
    );

    return conversations.map(conv => ({
      id: conv.id,
      status: conv.status,
      handoffStatus: conv.handoffStatus,
      handoffRequestedAt: conv.handoffRequestedAt,
      assignedAgentName: conv.assignedAgentName,
      startedAt: conv.startedAt,
      lastActivityAt: conv.updatedAt,
      visitorInfo: conv.visitorInfo,
      messageCount: conv._count.messages,
      lastMessage: conv.messages[0] || null,
    }));
  }

  /**
   * Conversation details and messages for the staff chat window
   * @param {Date|null} after - only return messages created at or after this time (callers de-duplicate by id)
   */
  async getConversationMessages(conversationId, userId, isAdmin = false, after = null) {
    const conversation = await this.getConversationForStaff(conversationId, userId, isAdmin);

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        content: { not: '' }, // Skip AI placeholders still generating
        ...(after ? { createdAt: { gte: after } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: 500,
    });

    return {
      conversation: this.formatConversation(conversation),
      messages: messages.map(msg => this.formatMessage(msg)),
    };
  }

  /**
   * Staff member takes over the conversation
   */
  async acceptConversation(conversationId, userId, isAdmin, agentName) {
    const conversation = await this.getConversationForStaff(conversationId, userId, isAdmin);
    this.assertConversationActive(conversation);

    const name = this.cleanAgentName(agentName);
    const alreadyMine = conversation.handoffStatus === 'ACTIVE' && conversation.assignedAgentId === userId;

    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        handoffStatus: 'ACTIVE',
        handoffRequestedAt: conversation.handoffRequestedAt || new Date(),
        handoffAcceptedAt: alreadyMine ? conversation.handoffAcceptedAt : new Date(),
        assignedAgentId: userId,
        assignedAgentName: name,
      },
      include: { chatbot: { select: { id: true, title: true, agentName: true, userId: true } } },
    });

    if (!alreadyMine) {
      await this.createNotice(conversationId, 'accepted', NOTICES.accepted(name));
      logger.info('Human handoff accepted', { conversationId, agentId: userId, agentName: name });
    }

    return this.formatConversation(updated);
  }

  /**
   * Staff member sends a message (takes over the conversation if needed)
   */
  async sendAgentMessage(conversationId, userId, isAdmin, content, agentName) {
    const text = typeof content === 'string' ? content.trim() : '';
    if (!text) {
      throw new ValidationError('Message content is required');
    }
    if (text.length > 5000) {
      throw new ValidationError('Message must not exceed 5000 characters');
    }

    const conversation = await this.getConversationForStaff(conversationId, userId, isAdmin);
    this.assertConversationActive(conversation);

    const name = this.cleanAgentName(agentName);

    // Replying to a conversation not yet taken over stops the AI from answering
    if (conversation.handoffStatus !== 'ACTIVE' || conversation.assignedAgentId !== userId) {
      await this.acceptConversation(conversationId, userId, isAdmin, name);
    }

    const message = await this.prisma.message.create({
      data: {
        id: uuidv4(),
        conversationId,
        sender: 'AGENT',
        content: text,
        metadata: {
          agentId: userId,
          agentName: name,
          timestamp: new Date().toISOString(),
        },
      },
    });

    // Keep the conversation alive for the inactivity cleanup worker
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    return this.formatMessage(message);
  }

  /**
   * Hand the conversation back to the AI
   */
  async releaseConversation(conversationId, userId, isAdmin) {
    const conversation = await this.getConversationForStaff(conversationId, userId, isAdmin);
    this.assertConversationActive(conversation);

    if (!this.isHandedOff(conversation)) {
      return this.formatConversation(conversation);
    }

    const updated = await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        handoffStatus: 'NONE',
        assignedAgentId: null,
        assignedAgentName: null,
      },
      include: { chatbot: { select: { id: true, title: true, agentName: true, userId: true } } },
    });

    await this.createNotice(conversationId, 'released', NOTICES.released);
    logger.info('Conversation handed back to AI', { conversationId, agentId: userId });

    return this.formatConversation(updated);
  }

  /**
   * End the conversation from the dashboard
   */
  async endConversation(conversationId, userId, isAdmin) {
    const conversation = await this.getConversationForStaff(conversationId, userId, isAdmin);
    this.assertConversationActive(conversation);

    // Lazy require: chatService is large and pulls in LangChain
    const chatService = require('../../chat/services/chatService');
    return chatService.endConversation(conversationId, 'agent_ended');
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  async getConversationForStaff(conversationId, userId, isAdmin = false) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { chatbot: { select: { id: true, title: true, agentName: true, userId: true } } },
    });

    if (!conversation || (!isAdmin && conversation.chatbot.userId !== userId)) {
      throw new NotFoundError('Conversation not found');
    }

    return conversation;
  }

  assertConversationActive(conversation) {
    if (conversation.status !== 'ACTIVE') {
      throw new ValidationError('This conversation has already ended');
    }
  }

  cleanAgentName(agentName) {
    const name = typeof agentName === 'string' ? agentName.trim().slice(0, 100) : '';
    return name || 'Support Agent';
  }

  formatConversation(conversation) {
    return {
      id: conversation.id,
      status: conversation.status,
      handoffStatus: conversation.handoffStatus,
      handoffRequestedAt: conversation.handoffRequestedAt,
      handoffAcceptedAt: conversation.handoffAcceptedAt,
      assignedAgentId: conversation.assignedAgentId,
      assignedAgentName: conversation.assignedAgentName,
      startedAt: conversation.startedAt,
      endedAt: conversation.endedAt,
      lastActivityAt: conversation.updatedAt,
      visitorInfo: conversation.visitorInfo,
      chatbot: conversation.chatbot
        ? { id: conversation.chatbot.id, title: conversation.chatbot.title, agentName: conversation.chatbot.agentName }
        : undefined,
    };
  }

  formatMessage(msg) {
    return {
      id: msg.id,
      sender: msg.sender,
      type: msg.metadata?.type === 'handoff_notice' ? 'notice' : 'message',
      content: msg.content,
      agentName: msg.metadata?.agentName || null,
      timestamp: msg.createdAt,
    };
  }
}

module.exports = new LiveChatService();
