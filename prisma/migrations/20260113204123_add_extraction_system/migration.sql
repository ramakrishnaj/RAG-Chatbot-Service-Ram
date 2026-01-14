-- CreateTable
CREATE TABLE "extraction_configs" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "display_name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "post_call_analysis_data" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "usage_count" INTEGER NOT NULL DEFAULT 0,
    "last_used_at" TIMESTAMP(3),

    CONSTRAINT "extraction_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chatbot_extraction_configs" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "chatbot_id" TEXT NOT NULL,
    "extraction_config_id" TEXT NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 5,

    CONSTRAINT "chatbot_extraction_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_analyses" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "conversation_id" TEXT NOT NULL,
    "extraction_config_id" TEXT,
    "call_summary" TEXT,
    "call_successful" BOOLEAN,
    "user_sentiment" TEXT,
    "extracted_data" JSONB NOT NULL DEFAULT '{}',
    "tokens_used" INTEGER,
    "processing_time" INTEGER,
    "model_used" TEXT,

    CONSTRAINT "conversation_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "extraction_configs_user_id_idx" ON "extraction_configs"("user_id");

-- CreateIndex
CREATE INDEX "extraction_configs_is_public_is_active_idx" ON "extraction_configs"("is_public", "is_active");

-- CreateIndex
CREATE INDEX "extraction_configs_is_active_idx" ON "extraction_configs"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "extraction_configs_user_id_name_key" ON "extraction_configs"("user_id", "name");

-- CreateIndex
CREATE INDEX "chatbot_extraction_configs_chatbot_id_is_enabled_idx" ON "chatbot_extraction_configs"("chatbot_id", "is_enabled");

-- CreateIndex
CREATE INDEX "chatbot_extraction_configs_extraction_config_id_idx" ON "chatbot_extraction_configs"("extraction_config_id");

-- CreateIndex
CREATE UNIQUE INDEX "chatbot_extraction_configs_chatbot_id_extraction_config_id_key" ON "chatbot_extraction_configs"("chatbot_id", "extraction_config_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_analyses_conversation_id_key" ON "conversation_analyses"("conversation_id");

-- CreateIndex
CREATE INDEX "conversation_analyses_conversation_id_idx" ON "conversation_analyses"("conversation_id");

-- CreateIndex
CREATE INDEX "conversation_analyses_extraction_config_id_idx" ON "conversation_analyses"("extraction_config_id");

-- CreateIndex
CREATE INDEX "conversation_analyses_created_at_idx" ON "conversation_analyses"("created_at");

-- AddForeignKey
ALTER TABLE "chatbot_extraction_configs" ADD CONSTRAINT "chatbot_extraction_configs_chatbot_id_fkey" FOREIGN KEY ("chatbot_id") REFERENCES "chatbots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chatbot_extraction_configs" ADD CONSTRAINT "chatbot_extraction_configs_extraction_config_id_fkey" FOREIGN KEY ("extraction_config_id") REFERENCES "extraction_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_analyses" ADD CONSTRAINT "conversation_analyses_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_analyses" ADD CONSTRAINT "conversation_analyses_extraction_config_id_fkey" FOREIGN KEY ("extraction_config_id") REFERENCES "extraction_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
