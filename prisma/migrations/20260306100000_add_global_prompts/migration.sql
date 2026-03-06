-- CreateTable
CREATE TABLE "global_prompts" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "content" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "apply_to_all_chatbots" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "global_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chatbot_global_prompts" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chatbot_id" TEXT NOT NULL,
    "global_prompt_id" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 5,

    CONSTRAINT "chatbot_global_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "global_prompts_user_id_is_active_idx" ON "global_prompts"("user_id", "is_active");

-- CreateIndex
CREATE INDEX "global_prompts_user_id_apply_to_all_chatbots_is_active_idx" ON "global_prompts"("user_id", "apply_to_all_chatbots", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "global_prompts_user_id_name_key" ON "global_prompts"("user_id", "name");

-- CreateIndex
CREATE INDEX "chatbot_global_prompts_chatbot_id_idx" ON "chatbot_global_prompts"("chatbot_id");

-- CreateIndex
CREATE INDEX "chatbot_global_prompts_global_prompt_id_idx" ON "chatbot_global_prompts"("global_prompt_id");

-- CreateIndex
CREATE UNIQUE INDEX "chatbot_global_prompts_chatbot_id_global_prompt_id_key" ON "chatbot_global_prompts"("chatbot_id", "global_prompt_id");

-- AddForeignKey
ALTER TABLE "chatbot_global_prompts" ADD CONSTRAINT "chatbot_global_prompts_chatbot_id_fkey" FOREIGN KEY ("chatbot_id") REFERENCES "chatbots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chatbot_global_prompts" ADD CONSTRAINT "chatbot_global_prompts_global_prompt_id_fkey" FOREIGN KEY ("global_prompt_id") REFERENCES "global_prompts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

