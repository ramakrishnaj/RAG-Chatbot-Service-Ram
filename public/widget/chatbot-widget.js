/**
 * Chatbot Widget
 * A floating chat widget that can be embedded in any website
 * 
 * Usage:
 * <script src="https://your-domain.com/widget/chatbot-widget.js" data-chatbot-id="your-chatbot-id"></script>
 */

(function() {
  'use strict';

  // Get chatbot ID from script tag
  const getCurrentScript = () => {
    return document.currentScript || 
           document.querySelector('script[data-chatbot-id]') ||
           (() => {
             const scripts = document.getElementsByTagName('script');
             return scripts[scripts.length - 1];
           })();
  };

  const script = getCurrentScript();
  const CHATBOT_ID = script?.getAttribute('data-chatbot-id');
  const API_BASE_URL = script?.getAttribute('data-api-url') || window.location.origin;

  if (!CHATBOT_ID) {
    console.error('Chatbot Widget: data-chatbot-id attribute is required');
    return;
  }

  // Generate unique session ID
  const SESSION_ID = Date.now().toString(36) + Math.random().toString(36).substr(2, 9);

  // Default configuration (will be overridden by server config)
  let config = {
    chatbotId: CHATBOT_ID,
    sessionId: SESSION_ID,
    apiBaseUrl: API_BASE_URL,
    title: "Chat Assistant",
    agentName: "Assistant",
    welcomeMessage: "Hello! How can I help you today?",
    placeholder: "Type your message...",
    appearance: {
      primaryColor: "#007bff",
      primaryColorHover: "#0056b3",
      borderRadius: "15px"
    },
    settings: {
      inactivityTimeout: 30,
      position: "bottom-right"
    }
  };

  // Main ChatBot Widget class
  class ChatbotWidget {
    constructor() {
      this.isOpen = false;
      this.isInitialized = false;
      this.conversationId = null;
      this.elements = {};
      this.inactivityTimer = null;
      this.isLoading = false;

      // Human agent handoff
      this.handoffStatus = 'NONE'; // NONE | REQUESTED | ACTIVE
      this.agentName = null;
      this.pollTimer = null;
      this.lastUpdateAt = null;
      this.seenMessageIds = new Set();
    }

    // Initialize the widget
    async init() {
      if (this.isInitialized) return;

      try {
        // Load chatbot configuration from server
        await this.loadConfig();
        
        // Create and inject the widget
        this.injectStyles();
        this.createElements();
        this.bindEvents();
        
        // Initialize chat session
        await this.initializeChat();
        
        this.isInitialized = true;
        console.log('Chatbot Widget initialized successfully');
      } catch (error) {
        console.error('Failed to initialize chatbot widget:', error);
      }
    }

    // Load chatbot configuration from server
    async loadConfig() {
      try {
        const response = await fetch(`${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/config`);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        if (data.success) {
          // Merge server config with defaults
          config = { ...config, ...data.data };
        }
      } catch (error) {
        console.warn('Failed to load chatbot config, using defaults:', error);
      }
    }

    // Initialize chat session (or resume existing one)
    async initializeChat() {
      try {
        const response = await fetch(`${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/chat/init`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sessionId: SESSION_ID,
            metadata: {
              userAgent: navigator.userAgent,
              url: window.location.href,
              referrer: document.referrer,
              timestamp: new Date().toISOString()
            }
          })
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        if (data.success) {
          this.conversationId = data.data.conversationId; // May be null if no conversation exists yet
          const resumed = data.data.resumed || false;
          
          if (resumed && this.conversationId) {
            console.log('Resumed conversation:', this.conversationId);
            // Load conversation history when resuming
            await this.loadConversationHistory();
            if (data.data.handoffStatus && data.data.handoffStatus !== 'NONE') {
              this.applyHandoff({ status: data.data.handoffStatus }, new Date().toISOString());
            }
          } else {
            // New session - conversation will be created on first message
            console.log('New session initialized, conversation will be created on first message');
            // Show welcome message for new sessions
            this.addMessage('bot', config.welcomeMessage);
          }
        }
      } catch (error) {
        console.error('Failed to initialize chat session:', error);
        this.addMessage('bot', config.welcomeMessage); // Show welcome message anyway
      }
    }

    // Load conversation history (for resumed conversations)
    async loadConversationHistory() {
      try {
        const response = await fetch(`${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/chat/history`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            conversationId: this.conversationId,
            limit: 20 // Load last 20 messages
          })
        });

        if (!response.ok) {
          console.warn('Failed to load conversation history');
          return;
        }

        const data = await response.json();
        if (data.success && data.data.messages && data.data.messages.length > 0) {
          // Add messages in chronological order
          data.data.messages.reverse().forEach(msg => {
            this.addMessage(
              msg.sender === 'USER' ? 'user' : 'bot',
              msg.content
            );
          });
          
          console.log(`Loaded ${data.data.messages.length} messages from conversation history`);
        }
      } catch (error) {
        console.warn('Error loading conversation history:', error);
        // Non-critical error, just continue without history
      }
    }

    // Inject CSS styles
    injectStyles() {
      if (document.getElementById('chatbot-widget-styles')) return;

      const styles = `
        .chatbot-widget-icon {
          position: fixed;
          ${config.settings.position === 'bottom-left' ? 'left: 25px;' : 'right: 25px;'}
          bottom: 25px;
          width: 60px;
          height: 60px;
          background-color: ${config.appearance.primaryColor};
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          z-index: 9999;
          transition: all 0.3s ease;
          border: none;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }

        .chatbot-widget-icon:hover {
          background-color: ${config.appearance.primaryColorHover};
          transform: scale(1.1);
          box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
        }

        .chatbot-widget-icon svg {
          width: 28px;
          height: 28px;
          fill: white;
        }

        .chatbot-widget-container {
          position: fixed;
          ${config.settings.position === 'bottom-left' ? 'left: 25px;' : 'right: 25px;'}
          bottom: 100px;
          width: 380px;
          height: 500px;
          background: white;
          border-radius: ${config.appearance.borderRadius};
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.12);
          z-index: 9998;
          display: none;
          flex-direction: column;
          overflow: hidden;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          animation: slideUp 0.3s ease-out;
        }

        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .chatbot-widget-container.show {
          display: flex;
        }

        .chatbot-widget-header {
          background-color: ${config.appearance.primaryColor};
          color: white;
          padding: 20px;
          text-align: center;
          position: relative;
        }

        .chatbot-widget-header-title {
          font-size: 18px;
          font-weight: 600;
          margin: 0;
        }

        .chatbot-widget-close {
          position: absolute;
          top: 50%;
          right: 20px;
          transform: translateY(-50%);
          background: none;
          border: none;
          color: white;
          font-size: 24px;
          cursor: pointer;
          width: 30px;
          height: 30px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          transition: background-color 0.3s ease;
        }

        .chatbot-widget-close:hover {
          background-color: rgba(255, 255, 255, 0.2);
        }

        .chatbot-widget-header-status {
          font-size: 12px;
          margin-top: 4px;
          opacity: 0.9;
        }

        .chatbot-widget-header-status:empty {
          display: none;
        }

        .chatbot-widget-human {
          margin-top: 8px;
          background: rgba(255, 255, 255, 0.18);
          border: 1px solid rgba(255, 255, 255, 0.5);
          color: white;
          font-size: 12px;
          padding: 4px 12px;
          border-radius: 999px;
          cursor: pointer;
          font-family: inherit;
          transition: background-color 0.3s ease;
        }

        .chatbot-widget-human:hover {
          background: rgba(255, 255, 255, 0.3);
        }

        .chatbot-widget-human[hidden] {
          display: none;
        }

        .chatbot-msg-notice {
          text-align: center;
          font-size: 12px;
          color: #6c757d;
          margin: 10px 0;
        }

        .chatbot-msg-agent-name {
          font-size: 11px;
          font-weight: 600;
          color: #6c757d;
          margin-bottom: 3px;
        }

        .chatbot-widget-messages {
          flex: 1;
          overflow-y: auto;
          padding: 20px;
          background-color: #f8f9fa;
        }

        .chatbot-msg {
          display: flex;
          margin-bottom: 15px;
          align-items: flex-start;
        }

        .chatbot-msg-bubble {
          max-width: 70%;
          padding: 12px 16px;
          border-radius: 18px;
          position: relative;
        }

        .chatbot-msg.left .chatbot-msg-bubble {
          background-color: #e9ecef;
          color: #333;
        }
        
        .chatbot-msg-text {
          line-height: 1.5;
          word-wrap: break-word;
        }
        
        .chatbot-msg-text strong {
          font-weight: 600;
        }
        
        .chatbot-msg-text em {
          font-style: italic;
        }
        
        .chatbot-msg-text ul,
        .chatbot-msg-text ol {
          margin: 8px 0;
          padding-left: 20px;
        }
        
        .chatbot-msg-text ul {
          list-style-type: disc;
        }
        
        .chatbot-msg-text ol {
          list-style-type: decimal;
        }
        
        .chatbot-msg-text li {
          margin: 4px 0;
          line-height: 1.4;
        }
        
        .chatbot-msg-text br {
          line-height: 1.5;
        }

        .chatbot-msg.right {
          justify-content: flex-end;
        }

        .chatbot-msg.right .chatbot-msg-bubble {
          background-color: ${config.appearance.primaryColor};
          color: white;
        }

        .chatbot-msg-text {
          font-size: 14px;
          line-height: 1.5;
          word-wrap: break-word;
        }

        .chatbot-msg-time {
          font-size: 11px;
          opacity: 0.7;
          margin-top: 4px;
        }

        .chatbot-widget-input-area {
          display: flex;
          padding: 20px;
          background-color: white;
          border-top: 1px solid #e9ecef;
          align-items: center;
          gap: 12px;
        }

        .chatbot-widget-input {
          flex: 1;
          padding: 12px 16px;
          border: 1px solid #e9ecef;
          border-radius: 25px;
          font-size: 14px;
          outline: none;
          transition: border-color 0.3s ease;
          font-family: inherit;
          resize: none;
          max-height: 100px;
        }

        .chatbot-widget-input:focus {
          border-color: ${config.appearance.primaryColor};
        }

        .chatbot-widget-send {
          padding: 12px 20px;
          background-color: ${config.appearance.primaryColor};
          color: white;
          border: none;
          border-radius: 25px;
          cursor: pointer;
          font-size: 14px;
          font-weight: 500;
          transition: background-color 0.3s ease;
          font-family: inherit;
        }

        .chatbot-widget-send:hover:not(:disabled) {
          background-color: ${config.appearance.primaryColorHover};
        }

        .chatbot-widget-send:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .chatbot-typing-indicator {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 8px 0;
        }

        .chatbot-typing-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background-color: #999;
          animation: typing 1.4s infinite ease-in-out;
        }

        .chatbot-typing-dot:nth-child(1) { animation-delay: -0.32s; }
        .chatbot-typing-dot:nth-child(2) { animation-delay: -0.16s; }

        @keyframes typing {
          0%, 80%, 100% {
            transform: scale(0);
            opacity: 0.5;
          }
          40% {
            transform: scale(1);
            opacity: 1;
          }
        }

        @media (max-width: 768px) {
          .chatbot-widget-container {
            width: 90vw;
            height: 80vh;
            ${config.settings.position === 'bottom-left' ? 'left: 5vw;' : 'right: 5vw;'}
            bottom: 80px;
          }

          .chatbot-widget-icon {
            width: 55px;
            height: 55px;
            bottom: 20px;
            ${config.settings.position === 'bottom-left' ? 'left: 20px;' : 'right: 20px;'}
          }
        }

        .chatbot-widget-messages::-webkit-scrollbar {
          width: 6px;
        }

        .chatbot-widget-messages::-webkit-scrollbar-track {
          background: #f1f1f1;
        }

        .chatbot-widget-messages::-webkit-scrollbar-thumb {
          background: #c1c1c1;
          border-radius: 3px;
        }
      `;

      const styleSheet = document.createElement('style');
      styleSheet.id = 'chatbot-widget-styles';
      styleSheet.textContent = styles;
      document.head.appendChild(styleSheet);
    }

    // Create DOM elements
    createElements() {
      // Chat icon
      const chatIcon = document.createElement('button');
      chatIcon.className = 'chatbot-widget-icon';
      chatIcon.innerHTML = `
        <svg viewBox="0 0 24 24">
          <path d="M20 2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h4l4 4 4-4h4c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 12H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z"/>
        </svg>
      `;

      // Chat container
      const chatContainer = document.createElement('div');
      chatContainer.className = 'chatbot-widget-container';
      chatContainer.innerHTML = `
        <div class="chatbot-widget-header">
          <div class="chatbot-widget-header-title">${config.title}</div>
          <div class="chatbot-widget-header-status"></div>
          <button type="button" class="chatbot-widget-human">Talk to a human</button>
          <button class="chatbot-widget-close">&times;</button>
        </div>
        <div class="chatbot-widget-messages"></div>
        <form class="chatbot-widget-input-area">
          <textarea class="chatbot-widget-input" placeholder="${config.placeholder}" rows="1"></textarea>
          <button type="submit" class="chatbot-widget-send">Send</button>
        </form>
      `;

      // Append to body
      document.body.appendChild(chatIcon);
      document.body.appendChild(chatContainer);

      // Store references
      this.elements = {
        icon: chatIcon,
        container: chatContainer,
        messages: chatContainer.querySelector('.chatbot-widget-messages'),
        input: chatContainer.querySelector('.chatbot-widget-input'),
        form: chatContainer.querySelector('.chatbot-widget-input-area'),
        sendBtn: chatContainer.querySelector('.chatbot-widget-send'),
        closeBtn: chatContainer.querySelector('.chatbot-widget-close'),
        humanBtn: chatContainer.querySelector('.chatbot-widget-human'),
        status: chatContainer.querySelector('.chatbot-widget-header-status')
      };

      // Auto-resize textarea
      this.elements.input.addEventListener('input', () => {
        this.elements.input.style.height = 'auto';
        this.elements.input.style.height = Math.min(this.elements.input.scrollHeight, 100) + 'px';
      });
    }

    // Bind event listeners
    bindEvents() {

      
      // Toggle chat
      this.elements.icon.addEventListener('click', () => this.toggleChat());
      
      // Close button
      if (this.elements.closeBtn) {
        this.elements.closeBtn.addEventListener('click', () => {
          console.log('[WIDGET] Close button clicked!');
          this.closeChat().catch(err => {
            console.error('[WIDGET] Error in closeChat:', err);
          });
        });
      } else {
        console.error('[WIDGET] Close button element not found!');
      }

      // Ask for a human agent
      this.elements.humanBtn.addEventListener('click', () => this.requestHuman());

      // Form submission
      this.elements.form.addEventListener('submit', (e) => this.handleSubmit(e));

      // Close on outside click (optional)
      document.addEventListener('click', (e) => {
        if (this.isOpen && 
            !this.elements.container.contains(e.target) && 
            !this.elements.icon.contains(e.target)) {
          // Uncomment to enable close on outside click
          // this.closeChat();
        }
      });

      // Enter key support (Shift+Enter for new line)
      this.elements.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          this.handleSubmit(e);
        }
      });

      // Reset inactivity timer on user activity
      this.elements.input.addEventListener('focus', () => this.resetInactivityTimer());
      this.elements.input.addEventListener('input', () => this.resetInactivityTimer());

      // End conversation when page is closed/refreshed
      window.addEventListener('beforeunload', () => {
        // Use sendBeacon for reliable delivery during page unload
        if (this.conversationId) {
          const endpointUrl = `${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/chat/${this.conversationId}/end`;
          const data = JSON.stringify({
            sessionId: SESSION_ID,
            reason: 'page_unload'
          });
          
          // sendBeacon is more reliable than fetch during unload
          if (navigator.sendBeacon) {
            const blob = new Blob([data], { type: 'application/json' });
            navigator.sendBeacon(endpointUrl, blob);
          } else {
            // Fallback for browsers that don't support sendBeacon
            fetch(endpointUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: data,
              keepalive: true // Keep request alive during page unload
            });
          }
          
          // Clear local data
          sessionStorage.removeItem(`chatbot_${CHATBOT_ID}_conversationId`);
        }
      });
    }

    // Toggle chat visibility
    async toggleChat() {
      if (this.isOpen) {
        await this.closeChat();
      } else {
        await this.openChat();
      }
    }

    // Open chat
    async openChat() {
      this.elements.container.classList.add('show');
      this.elements.input.focus();
      this.isOpen = true;
      this.resetInactivityTimer();
      
      // If no conversation exists, start a new one
      if (!this.conversationId) {
        // Clear any existing messages
        this.elements.messages.innerHTML = '';
        
        // Initialize a new chat session
        await this.initializeChat();
      }
    }

    // Close chat
    async closeChat() {
      this.elements.container.classList.remove('show');
      this.isOpen = false;
      this.clearInactivityTimer();
      
      // End the current conversation when closing the widget
      await this.endCurrentConversation();
    }

    // End the current conversation (separated for reusability)
    async endCurrentConversation() {
      if (!this.conversationId) {
        return;
      }

      const conversationIdToEnd = this.conversationId;
      this.resetHandoff();

      try {
        const response = await fetch(`${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/chat/${conversationIdToEnd}/end`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sessionId: SESSION_ID,
            reason: 'user_closed_widget'
          }),
        });


        if (response.ok) {
          const data = await response.json();
        } else {
          console.warn('[WIDGET] Failed to end conversation, status:', response.status);
        }
        
        // Clear conversation data regardless of response
        this.conversationId = null;
        sessionStorage.removeItem(`chatbot_${CHATBOT_ID}_conversationId`);
        
      } catch (error) {
        console.error('[WIDGET] Error ending conversation:', error);
        // Still clear the conversation data even if the request fails
        this.conversationId = null;
        sessionStorage.removeItem(`chatbot_${CHATBOT_ID}_conversationId`);
      }
    }

    // Handle form submission
    async handleSubmit(e) {
      e.preventDefault();
      const message = this.elements.input.value.trim();
      if (!message || this.isLoading) return;

      // Add user message
      this.addMessage('user', message);
      
      // Clear input
      this.elements.input.value = '';
      this.elements.input.style.height = 'auto';
      
      // Get bot response
      await this.getBotResponse(message);
      
      this.resetInactivityTimer();
    }

    // Convert markdown to HTML (simple parser for common markdown)
    markdownToHtml(text) {
      if (!text) return '';
      
      // Escape HTML first to prevent XSS
      const escapeHtml = (str) => {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
      };
      
      // Split into lines for processing
      const lines = text.split('\n');
      const result = [];
      let inOrderedList = false;
      let inUnorderedList = false;
      
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        
        // Check for numbered list (1. item)
        const numberedMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numberedMatch) {
          if (inUnorderedList) {
            result.push('</ul>');
            inUnorderedList = false;
          }
          if (!inOrderedList) {
            result.push('<ol>');
            inOrderedList = true;
          }
          // Escape and process markdown in list item content
          let itemContent = escapeHtml(numberedMatch[2]);
          itemContent = this.processInlineMarkdown(itemContent);
          result.push(`<li>${itemContent}</li>`);
          continue;
        }
        
        // Check for bullet list (- item or * item, but not if it's part of bold/italic)
        const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
        if (bulletMatch && !trimmed.match(/\*\*/)) {
          if (inOrderedList) {
            result.push('</ol>');
            inOrderedList = false;
          }
          if (!inUnorderedList) {
            result.push('<ul>');
            inUnorderedList = true;
          }
          // Escape and process markdown in list item content
          let itemContent = escapeHtml(bulletMatch[1]);
          itemContent = this.processInlineMarkdown(itemContent);
          result.push(`<li>${itemContent}</li>`);
          continue;
        }
        
        // Close any open lists
        if (inOrderedList) {
          result.push('</ol>');
          inOrderedList = false;
        }
        if (inUnorderedList) {
          result.push('</ul>');
          inUnorderedList = false;
        }
        
        // Add the line (empty lines become breaks)
        if (trimmed === '') {
          result.push('<br>');
        } else {
          result.push(escapeHtml(line));
        }
      }
      
      // Close any remaining open lists
      if (inOrderedList) {
        result.push('</ol>');
      }
      if (inUnorderedList) {
        result.push('</ul>');
      }
      
      let html = result.join('\n');
      
      // Process inline markdown (bold, italic) in the entire HTML
      html = this.processInlineMarkdown(html);
      
      // Convert remaining line breaks to <br> (but not if already <br>)
      html = html.replace(/([^\n])\n([^\n<])/g, '$1<br>$2');
      html = html.replace(/\n\n+/g, '<br><br>');
      
      return html;
    }
    
    // Process inline markdown (bold and italic)
    processInlineMarkdown(text) {
      // Convert **bold** to <strong>
      let html = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      
      // Convert *italic* to <em> (but not if it's part of **bold**)
      // Use a more careful regex that doesn't match **bold**
      html = html.replace(/(?<!\*)\*([^*\n<>]+?)\*(?!\*)/g, '<em>$1</em>');
      
      return html;
    }

    // Add message to chat
    addMessage(sender, text, isTyping = false) {
      const isUser = sender === 'user';
      const side = isUser ? 'right' : 'left';
      const time = new Date().toLocaleTimeString('en-US', { 
        hour: 'numeric', 
        minute: '2-digit',
        hour12: true 
      });

      const messageElement = document.createElement('div');
      messageElement.className = `chatbot-msg ${side}`;
      if (isTyping) messageElement.id = 'chatbot-typing-indicator';
      
      // Format bot messages with markdown, keep user messages as plain text
      const formattedText = isTyping 
        ? this.createTypingIndicator() 
        : (isUser ? this.escapeHtml(text) : this.markdownToHtml(text));
      
      messageElement.innerHTML = `
        <div class="chatbot-msg-bubble">
          <div class="chatbot-msg-text">${formattedText}</div>
          <div class="chatbot-msg-time">${time}</div>
        </div>
      `;

      this.elements.messages.appendChild(messageElement);
      this.scrollToBottom();
    }
    
    // Escape HTML for user messages
    escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }

    // Create typing indicator
    createTypingIndicator() {
      return `
        <div class="chatbot-typing-indicator">
          <div class="chatbot-typing-dot"></div>
          <div class="chatbot-typing-dot"></div>
          <div class="chatbot-typing-dot"></div>
        </div>
      `;
    }

    // Get bot response with streaming support
    async getBotResponse(message) {


      // Show typing indicator (not while a human agent is handling the chat)
      if (this.handoffStatus === 'NONE') {
        this.addMessage('bot', '', true);
      }
      this.elements.sendBtn.disabled = true;
      this.isLoading = true;

      try {
        const requestBody = {
          conversationId: this.conversationId || null, // May be null on first message
          sessionId: SESSION_ID, // Always include sessionId
          message: message,
          stream: true, // Enable streaming
          metadata: {
            userAgent: navigator.userAgent,
            url: window.location.href,
            timestamp: new Date().toISOString()
          }
        };

        const response = await fetch(`${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/chat/message`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody)
        });

        // Remove typing indicator
        const typingIndicator = document.getElementById('chatbot-typing-indicator');
        if (typingIndicator) {
          typingIndicator.remove();
        }

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        // Check if response is streaming (text/event-stream)
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('text/event-stream')) {
          // Handle streaming response
          await this.handleStreamingResponse(response);
        } else {
          // Fallback to non-streaming response
          const data = await response.json();
          if (data.success) {
            if (data.data.response) {
              this.addMessage('bot', data.data.response);
            }
            // Store conversationId if it was just created (first message)
            if (data.data.conversationId && !this.conversationId) {
              this.conversationId = data.data.conversationId;
              sessionStorage.setItem(`chatbot_${CHATBOT_ID}_conversationId`, this.conversationId);
            }
            if (data.data.handoff) {
              this.applyHandoff(data.data.handoff, data.data.timestamp);
            }
          } else {
            throw new Error(data.message || 'Unknown error');
          }
        }
      } catch (error) {
        console.error('Failed to get bot response:', error);
        
        // Remove typing indicator
        const typingIndicator = document.getElementById('chatbot-typing-indicator');
        if (typingIndicator) {
          typingIndicator.remove();
        }
        
        this.addMessage('bot', "Sorry, I'm having trouble responding right now. Please try again in a moment.");
      } finally {
        this.elements.sendBtn.disabled = false;
        this.isLoading = false;
      }
    }

    // Handle streaming response (Server-Sent Events)
    async handleStreamingResponse(response) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let messageElement = null;
      let accumulatedText = '';

      try {
        // Create message element for streaming
        const isUser = false;
        const side = 'left';
        const time = new Date().toLocaleTimeString('en-US', { 
          hour: 'numeric', 
          minute: '2-digit',
          hour12: true 
        });

        messageElement = document.createElement('div');
        messageElement.className = `chatbot-msg ${side}`;
        messageElement.innerHTML = `
          <div class="chatbot-msg-bubble">
            <div class="chatbot-msg-text" id="streaming-message-content"></div>
            <div class="chatbot-msg-time">${time}</div>
          </div>
        `;
        this.elements.messages.appendChild(messageElement);
        const contentElement = messageElement.querySelector('#streaming-message-content');

        while (true) {
          const { done, value } = await reader.read();
          
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                
                if (data.type === 'token') {
                  // Append token to accumulated text
                  accumulatedText += data.content;
                  // Update message content with markdown formatting
                  const formattedText = this.markdownToHtml(accumulatedText);
                  contentElement.innerHTML = formattedText;
                  this.scrollToBottom();
                } else if (data.type === 'done') {
                  // Finalize message with complete text
                  const finalFormattedText = this.markdownToHtml(accumulatedText);
                  contentElement.innerHTML = finalFormattedText;
                  // Store final metadata if needed
                  if (data.messageId) {
                    messageElement.dataset.messageId = data.messageId;
                  }
                  // Store conversationId if it was just created (first message)
                  if (data.conversationId && !this.conversationId) {
                    this.conversationId = data.conversationId;
                    sessionStorage.setItem(`chatbot_${CHATBOT_ID}_conversationId`, this.conversationId);
                    console.log('[WIDGET] Conversation created:', this.conversationId);
                  }
                  // A human agent is (or will be) handling the chat: no AI reply
                  if (data.handoff) {
                    if (!accumulatedText) {
                      messageElement.remove();
                    }
                    this.applyHandoff(data.handoff, data.timestamp);
                  }
                  this.scrollToBottom();
                  return;
                } else if (data.type === 'error') {
                  throw new Error(data.error || 'Streaming error occurred');
                }
              } catch (parseError) {
                console.warn('Failed to parse SSE data:', parseError);
              }
            }
          }
        }
      } catch (error) {
        console.error('Error reading stream:', error);
        if (messageElement) {
          messageElement.remove();
        }
        throw error;
      } finally {
        reader.releaseLock();
      }
    }

    // Ask for a human agent (the server detects the request and hands off)
    requestHuman() {
      if (this.handoffStatus !== 'NONE' || this.isLoading) return;
      this.sendMessage("I'd like to talk to a human agent.");
    }

    // Apply handoff state from the server and poll for agent replies
    applyHandoff(handoff, since) {
      this.handoffStatus = handoff.status || 'NONE';
      if (handoff.agentName !== undefined) {
        this.agentName = handoff.agentName;
      }
      this.updateHandoffUI();

      if (this.handoffStatus === 'NONE') {
        this.stopPolling();
      } else {
        this.startPolling(since);
      }
    }

    // Reflect handoff state in the header
    updateHandoffUI() {
      const { humanBtn, status } = this.elements;
      if (!humanBtn) return;

      humanBtn.hidden = this.handoffStatus !== 'NONE';
      if (this.handoffStatus === 'REQUESTED') {
        status.textContent = 'Waiting for a team member…';
      } else if (this.handoffStatus === 'ACTIVE') {
        status.textContent = `Chatting with ${this.agentName || 'a team member'}`;
      } else {
        status.textContent = '';
      }
    }

    // Back to the AI (new conversation, or agent handed it back)
    resetHandoff() {
      this.stopPolling();
      this.handoffStatus = 'NONE';
      this.agentName = null;
      this.lastUpdateAt = null;
      this.seenMessageIds.clear();
      this.updateHandoffUI();
    }

    startPolling(since) {
      if (this.pollTimer) return;
      this.lastUpdateAt = since || new Date().toISOString();
      this.pollTimer = setInterval(() => this.pollUpdates(), 3000);
    }

    stopPolling() {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
    }

    // Fetch agent replies and handoff status changes
    async pollUpdates() {
      if (!this.conversationId || this.isPolling) return;
      this.isPolling = true;

      try {
        const params = new URLSearchParams({ sessionId: SESSION_ID });
        if (this.lastUpdateAt) params.set('after', this.lastUpdateAt);

        const response = await fetch(
          `${config.apiBaseUrl}/api/v1/widget/${CHATBOT_ID}/chat/${this.conversationId}/updates?${params}`
        );

        if (response.status === 404) {
          this.resetHandoff();
          return;
        }
        if (!response.ok) return; // Try again on the next tick

        const data = await response.json();
        if (!data.success) return;

        const updates = data.data;
        for (const msg of updates.messages) {
          if (this.seenMessageIds.has(msg.id)) continue;
          this.seenMessageIds.add(msg.id);

          if (msg.type === 'notice') {
            this.addNotice(msg.content);
          } else {
            this.addAgentMessage(msg.agentName || updates.agentName, msg.content);
          }
          if (!this.lastUpdateAt || msg.timestamp > this.lastUpdateAt) {
            this.lastUpdateAt = msg.timestamp;
          }
        }

        if (updates.status !== 'ACTIVE') {
          this.addNotice('This chat has ended. Send a message to start a new one.');
          this.resetHandoff();
          this.conversationId = null;
          sessionStorage.removeItem(`chatbot_${CHATBOT_ID}_conversationId`);
          return;
        }

        if (updates.handoffStatus !== this.handoffStatus || updates.agentName !== this.agentName) {
          this.applyHandoff({ status: updates.handoffStatus, agentName: updates.agentName }, this.lastUpdateAt);
        }
      } catch (error) {
        console.warn('[WIDGET] Failed to poll for agent replies:', error);
      } finally {
        this.isPolling = false;
      }
    }

    // Centered status line (e.g. "Sarah has joined the chat.")
    addNotice(text) {
      const noticeElement = document.createElement('div');
      noticeElement.className = 'chatbot-msg-notice';
      noticeElement.textContent = text;
      this.elements.messages.appendChild(noticeElement);
      this.scrollToBottom();
    }

    // Message from a human agent, labelled with their name
    addAgentMessage(agentName, text) {
      this.addMessage('bot', text);
      const bubble = this.elements.messages.lastElementChild?.querySelector('.chatbot-msg-bubble');
      if (bubble && agentName) {
        const label = document.createElement('div');
        label.className = 'chatbot-msg-agent-name';
        label.textContent = agentName;
        bubble.prepend(label);
      }
    }

    // Scroll to bottom of messages
    scrollToBottom() {
      this.elements.messages.scrollTop = this.elements.messages.scrollHeight;
    }

    // Reset inactivity timer
    resetInactivityTimer() {
      this.clearInactivityTimer();
      
      if (config.settings.inactivityTimeout > 0) {
        this.inactivityTimer = setTimeout(() => {
          if (this.isOpen) {
            this.addMessage('bot', "I notice you've been inactive for a while. Feel free to continue our conversation anytime!");
          }
        }, config.settings.inactivityTimeout * 60 * 1000); // Convert minutes to milliseconds
      }
    }

    // Clear inactivity timer
    clearInactivityTimer() {
      if (this.inactivityTimer) {
        clearTimeout(this.inactivityTimer);
        this.inactivityTimer = null;
      }
    }

    // Public API methods
    open() {
      this.openChat();
    }

    close() {
      this.closeChat();
    }

    sendMessage(message) {
      this.elements.input.value = message;
      this.handleSubmit(new Event('submit'));
    }
  }

  // Initialize widget when DOM is ready
  function initWidget() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        const widget = new ChatbotWidget();
        widget.init();
        window.ChatbotWidget = widget; // Expose for external control
      });
    } else {
      const widget = new ChatbotWidget();
      widget.init();
      window.ChatbotWidget = widget; // Expose for external control
    }
  }

  // Start initialization
  initWidget();

})();
