
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_jobs": {
                  Row: {
                    "created_at": string,"error": string | null,"id": string,"kind": string,"state": NonNullable<Json>,"status": Database["public"]['Enums']["ai_job_status"],"step": number,"target_id": string | null,"total_steps": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"id"?: string,"kind": string,"state"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["ai_job_status"],"step"?: number,"target_id"?: string | null,"total_steps"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"id"?: string,"kind"?: string,"state"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["ai_job_status"],"step"?: number,"target_id"?: string | null,"total_steps"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_proposals": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"id": string,"kind": string,"payload": NonNullable<Json>,"result": Json | null,"status": Database["public"]['Enums']["ai_proposal_status"],"summary": string,"title": string,"updated_at": string,"user_exam_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"id"?: string,"kind": string,"payload": NonNullable<Json>,"result"?: Json | null,"status"?: Database["public"]['Enums']["ai_proposal_status"],"summary"?: string,"title": string,"updated_at"?: string,"user_exam_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"id"?: string,"kind"?: string,"payload"?: NonNullable<Json>,"result"?: Json | null,"status"?: Database["public"]['Enums']["ai_proposal_status"],"summary"?: string,"title"?: string,"updated_at"?: string,"user_exam_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_proposals_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"ai_usage": {
                  Row: {
                    "input_tokens": number,"month": string,"output_tokens": number,"requests": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "input_tokens"?: number,"month": string,"output_tokens"?: number,"requests"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "input_tokens"?: number,"month"?: string,"output_tokens"?: number,"requests"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage_global": {
                  Row: {
                    "input_tokens": number,"month": string,"output_tokens": number,"requests": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "input_tokens"?: number,"month": string,"output_tokens"?: number,"requests"?: number,"updated_at"?: string
                  }
                  Update: {
                    "input_tokens"?: number,"month"?: string,"output_tokens"?: number,"requests"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bancas": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"originals_hidden": boolean,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"originals_hidden"?: boolean,"website"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"originals_hidden"?: boolean,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"chat_messages": {
                  Row: {
                    "content": string,"created_at": string,"id": string,"proposal_ids": (string)[],"role": string,"sources": NonNullable<Json>,"turns": Json | null,"user_exam_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string,"id"?: string,"proposal_ids"?: (string)[],"role": string,"sources"?: NonNullable<Json>,"turns"?: Json | null,"user_exam_id": string,"user_id"?: string
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"id"?: string,"proposal_ids"?: (string)[],"role"?: string,"sources"?: NonNullable<Json>,"turns"?: Json | null,"user_exam_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_messages_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"edital_readings": {
                  Row: {
                    "created_at": string,"general": Json | null,"model": string | null,"pages": number,"roles": NonNullable<Json>,"sha256": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"general"?: Json | null,"model"?: string | null,"pages": number,"roles"?: NonNullable<Json>,"sha256": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"general"?: Json | null,"model"?: string | null,"pages"?: number,"roles"?: NonNullable<Json>,"sha256"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"edital_topics": {
                  Row: {
                    "created_at": string,"discipline": string,"id": string,"position": number,"retired_at": string | null,"role_id": string,"subject_id": string | null,"subject_topic_id": string | null,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"discipline": string,"id"?: string,"position"?: number,"retired_at"?: string | null,"role_id": string,"subject_id"?: string | null,"subject_topic_id"?: string | null,"text": string
                  }
                  Update: {
                    "created_at"?: string,"discipline"?: string,"id"?: string,"position"?: number,"retired_at"?: string | null,"role_id"?: string,"subject_id"?: string | null,"subject_topic_id"?: string | null,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "edital_topics_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "exam_roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "edital_topics_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "edital_topics_subject_topic_id_fkey"
      columns: ["subject_topic_id"]
isOneToOne: false
      referencedRelation: "subject_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"essay_attempts": {
                  Row: {
                    "corrected_at": string | null,"correction": Json | null,"created_at": string,"id": string,"limit_minutes": number | null,"prompt_id": string,"rewrite": string | null,"started_at": string,"submitted_at": string | null,"text": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "corrected_at"?: string | null,"correction"?: Json | null,"created_at"?: string,"id"?: string,"limit_minutes"?: number | null,"prompt_id": string,"rewrite"?: string | null,"started_at"?: string,"submitted_at"?: string | null,"text"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "corrected_at"?: string | null,"correction"?: Json | null,"created_at"?: string,"id"?: string,"limit_minutes"?: number | null,"prompt_id"?: string,"rewrite"?: string | null,"started_at"?: string,"submitted_at"?: string | null,"text"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "essay_attempts_prompt_id_user_id_fkey"
      columns: ["prompt_id","user_id"]
isOneToOne: false
      referencedRelation: "essay_prompts"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"essay_prompts": {
                  Row: {
                    "created_at": string,"id": string,"max_lines": number | null,"max_score": number | null,"min_lines": number | null,"origin": string,"rubric": Json | null,"statement": string,"title": string,"updated_at": string,"user_exam_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"max_lines"?: number | null,"max_score"?: number | null,"min_lines"?: number | null,"origin"?: string,"rubric"?: Json | null,"statement": string,"title": string,"updated_at"?: string,"user_exam_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"max_lines"?: number | null,"max_score"?: number | null,"min_lines"?: number | null,"origin"?: string,"rubric"?: Json | null,"statement"?: string,"title"?: string,"updated_at"?: string,"user_exam_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "essay_prompts_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"exam_edital_versions": {
                  Row: {
                    "baseline": Json | null,"changes": NonNullable<Json>,"created_at": string,"created_by": string | null,"edital_path": string | null,"edital_sha256": string | null,"exam_id": string,"id": string,"note": string | null,"published_at": string | null,"status": string,"updated_at": string,"version": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "baseline"?: Json | null,"changes"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"edital_path"?: string | null,"edital_sha256"?: string | null,"exam_id": string,"id"?: string,"note"?: string | null,"published_at"?: string | null,"status"?: string,"updated_at"?: string,"version"?: number | null
                  }
                  Update: {
                    "baseline"?: Json | null,"changes"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"edital_path"?: string | null,"edital_sha256"?: string | null,"exam_id"?: string,"id"?: string,"note"?: string | null,"published_at"?: string | null,"status"?: string,"updated_at"?: string,"version"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_edital_versions_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_publication_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decision_note": string,"exam_id": string,"id": string,"note": string,"requested_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decision_note"?: string,"exam_id": string,"id"?: string,"note"?: string,"requested_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decision_note"?: string,"exam_id"?: string,"id"?: string,"note"?: string,"requested_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_publication_requests_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_roles": {
                  Row: {
                    "created_at": string,"exam_id": string,"id": string,"name": string,"position": number,"rules": NonNullable<Json>,"salary": string | null,"updated_at": string,"vacancies": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exam_id": string,"id"?: string,"name": string,"position"?: number,"rules"?: NonNullable<Json>,"salary"?: string | null,"updated_at"?: string,"vacancies"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"exam_id"?: string,"id"?: string,"name"?: string,"position"?: number,"rules"?: NonNullable<Json>,"salary"?: string | null,"updated_at"?: string,"vacancies"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_roles_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    }
                  ]
                },"exams": {
                  Row: {
                    "banca_id": string | null,"created_at": string,"created_by": string | null,"edital_path": string | null,"edital_sha256": string | null,"edital_version": number,"exam_date": string | null,"id": string,"is_public": boolean,"official_url": string | null,"organization": string | null,"registration_end": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "banca_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"edital_path"?: string | null,"edital_sha256"?: string | null,"edital_version"?: number,"exam_date"?: string | null,"id"?: string,"is_public"?: boolean,"official_url"?: string | null,"organization"?: string | null,"registration_end"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "banca_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"edital_path"?: string | null,"edital_sha256"?: string | null,"edital_version"?: number,"exam_date"?: string | null,"id"?: string,"is_public"?: boolean,"official_url"?: string | null,"organization"?: string | null,"registration_end"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exams_banca_id_fkey"
      columns: ["banca_id"]
isOneToOne: false
      referencedRelation: "bancas"
      referencedColumns: ["id"]
    }
                  ]
                },"forum_blocks": {
                  Row: {
                    "blocked_by": string | null,"created_at": string,"reason": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_by"?: string | null,"created_at"?: string,"reason"?: string,"user_id": string
                  }
                  Update: {
                    "blocked_by"?: string | null,"created_at"?: string,"reason"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"forum_posts": {
                  Row: {
                    "ai_answer": boolean,"author_id": string | null,"body": string,"created_at": string,"deleted_at": string | null,"edited_at": string | null,"exam_id": string | null,"id": string,"parent_id": string | null,"pinned": boolean,"question_id": string | null,"reply_count": number,"role_id": string | null,"status": string,"title": string | null,"updated_at": string,"useful_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_answer"?: boolean,"author_id"?: string | null,"body": string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"exam_id"?: string | null,"id"?: string,"parent_id"?: string | null,"pinned"?: boolean,"question_id"?: string | null,"reply_count"?: number,"role_id"?: string | null,"status"?: string,"title"?: string | null,"updated_at"?: string,"useful_count"?: number
                  }
                  Update: {
                    "ai_answer"?: boolean,"author_id"?: string | null,"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"exam_id"?: string | null,"id"?: string,"parent_id"?: string | null,"pinned"?: boolean,"question_id"?: string | null,"reply_count"?: number,"role_id"?: string | null,"status"?: string,"title"?: string | null,"updated_at"?: string,"useful_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "forum_posts_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "forum_posts_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "forum_posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "forum_posts_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "forum_posts_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "exam_roles"
      referencedColumns: ["id"]
    }
                  ]
                },"forum_reports": {
                  Row: {
                    "created_at": string,"id": string,"post_id": string,"reason": string,"reporter_id": string,"resolved_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"post_id": string,"reason": string,"reporter_id"?: string,"resolved_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"post_id"?: string,"reason"?: string,"reporter_id"?: string,"resolved_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "forum_reports_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "forum_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"forum_votes": {
                  Row: {
                    "created_at": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"post_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "forum_votes_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "forum_posts"
      referencedColumns: ["id"]
    }
                  ]
                },"global_material_requests": {
                  Row: {
                    "after_section": number | null,"created_at": string,"decided_at": string | null,"global_material_id": string,"id": string,"origin": string,"reason": string,"requested_by": string | null,"status": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "after_section"?: number | null,"created_at"?: string,"decided_at"?: string | null,"global_material_id": string,"id"?: string,"origin"?: string,"reason"?: string,"requested_by"?: string | null,"status"?: string,"text": string
                  }
                  Update: {
                    "after_section"?: number | null,"created_at"?: string,"decided_at"?: string | null,"global_material_id"?: string,"id"?: string,"origin"?: string,"reason"?: string,"requested_by"?: string | null,"status"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "global_material_requests_global_material_id_fkey"
      columns: ["global_material_id"]
isOneToOne: false
      referencedRelation: "global_materials"
      referencedColumns: ["id"]
    }
                  ]
                },"global_materials": {
                  Row: {
                    "content": string,"created_at": string,"created_by": string | null,"id": string,"model": string | null,"reviewed": boolean,"subject_id": string | null,"title": string,"topic_key": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"model"?: string | null,"reviewed"?: boolean,"subject_id"?: string | null,"title": string,"topic_key": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"model"?: string | null,"reviewed"?: boolean,"subject_id"?: string | null,"title"?: string,"topic_key"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "global_materials_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                },"material_shares": {
                  Row: {
                    "created_at": string,"id": string,"material_id": string,"owner_id": string,"recipient_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"material_id": string,"owner_id"?: string,"recipient_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"material_id"?: string,"owner_id"?: string,"recipient_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_shares_material_id_owner_id_fkey"
      columns: ["material_id","owner_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"material_topics": {
                  Row: {
                    "created_at": string,"material_id": string,"sections": string | null,"topic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"material_id": string,"sections"?: string | null,"topic_id": string
                  }
                  Update: {
                    "created_at"?: string,"material_id"?: string,"sections"?: string | null,"topic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_topics_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_topics_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "edital_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"material_versions": {
                  Row: {
                    "author_kind": Database["public"]['Enums']["content_author"],"content": string,"created_at": string,"id": string,"material_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_kind"?: Database["public"]['Enums']["content_author"],"content": string,"created_at"?: string,"id"?: string,"material_id": string,"version": number
                  }
                  Update: {
                    "author_kind"?: Database["public"]['Enums']["content_author"],"content"?: string,"created_at"?: string,"id"?: string,"material_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_versions_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"materials": {
                  Row: {
                    "ai_generated": boolean,"content": string | null,"created_at": string,"current_version": number,"file_path": string | null,"file_size": number | null,"global_id": string | null,"id": string,"kind": Database["public"]['Enums']["material_kind"],"owner_id": string,"reviewed": boolean,"source_material_id": string | null,"title": string,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_generated"?: boolean,"content"?: string | null,"created_at"?: string,"current_version"?: number,"file_path"?: string | null,"file_size"?: number | null,"global_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["material_kind"],"owner_id"?: string,"reviewed"?: boolean,"source_material_id"?: string | null,"title": string,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "ai_generated"?: boolean,"content"?: string | null,"created_at"?: string,"current_version"?: number,"file_path"?: string | null,"file_size"?: number | null,"global_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["material_kind"],"owner_id"?: string,"reviewed"?: boolean,"source_material_id"?: string | null,"title"?: string,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "materials_global_id_fkey"
      columns: ["global_id"]
isOneToOne: false
      referencedRelation: "global_materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "materials_source_material_id_fkey"
      columns: ["source_material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"mock_exam_items": {
                  Row: {
                    "annulled": boolean,"answer": string | null,"answered_at": string | null,"block": number,"choice": string | null,"correct": boolean | null,"id": string,"marked": boolean,"mock_exam_id": string,"position": number,"question_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "annulled"?: boolean,"answer"?: string | null,"answered_at"?: string | null,"block"?: number,"choice"?: string | null,"correct"?: boolean | null,"id"?: string,"marked"?: boolean,"mock_exam_id": string,"position": number,"question_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "annulled"?: boolean,"answer"?: string | null,"answered_at"?: string | null,"block"?: number,"choice"?: string | null,"correct"?: boolean | null,"id"?: string,"marked"?: boolean,"mock_exam_id"?: string,"position"?: number,"question_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mock_exam_items_mock_exam_id_user_id_fkey"
      columns: ["mock_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "mock_exams"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "mock_exam_items_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"mock_exams": {
                  Row: {
                    "created_at": string,"deadline_at": string | null,"duration_minutes": number | null,"finished_at": string | null,"id": string,"kind": string,"prior_exam_id": string | null,"rules": NonNullable<Json>,"sheet_format": Database["public"]['Enums']["question_format"] | null,"sheet_key": (string)[] | null,"sheet_path": string | null,"started_at": string | null,"title": string,"updated_at": string,"user_exam_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deadline_at"?: string | null,"duration_minutes"?: number | null,"finished_at"?: string | null,"id"?: string,"kind": string,"prior_exam_id"?: string | null,"rules"?: NonNullable<Json>,"sheet_format"?: Database["public"]['Enums']["question_format"] | null,"sheet_key"?: (string)[] | null,"sheet_path"?: string | null,"started_at"?: string | null,"title": string,"updated_at"?: string,"user_exam_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deadline_at"?: string | null,"duration_minutes"?: number | null,"finished_at"?: string | null,"id"?: string,"kind"?: string,"prior_exam_id"?: string | null,"rules"?: NonNullable<Json>,"sheet_format"?: Database["public"]['Enums']["question_format"] | null,"sheet_key"?: (string)[] | null,"sheet_path"?: string | null,"started_at"?: string | null,"title"?: string,"updated_at"?: string,"user_exam_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mock_exams_prior_exam_id_fkey"
      columns: ["prior_exam_id"]
isOneToOne: false
      referencedRelation: "prior_exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mock_exams_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"dedupe_key": string | null,"href": string | null,"id": string,"kind": string,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"href"?: string | null,"id"?: string,"kind": string,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"href"?: string | null,"id"?: string,"kind"?: string,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"prior_exams": {
                  Row: {
                    "answer_key_path": string | null,"answer_key_section": string | null,"banca_id": string,"booklet_name": string | null,"booklet_path": string,"booklet_sha256": string,"created_at": string,"format": Database["public"]['Enums']["question_format"],"hidden": boolean,"id": string,"official_url": string | null,"organization": string,"published_at": string | null,"role": string,"status": Database["public"]['Enums']["prior_exam_status"],"updated_at": string,"uploaded_by": string | null,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_key_path"?: string | null,"answer_key_section"?: string | null,"banca_id": string,"booklet_name"?: string | null,"booklet_path": string,"booklet_sha256": string,"created_at"?: string,"format": Database["public"]['Enums']["question_format"],"hidden"?: boolean,"id"?: string,"official_url"?: string | null,"organization": string,"published_at"?: string | null,"role": string,"status"?: Database["public"]['Enums']["prior_exam_status"],"updated_at"?: string,"uploaded_by"?: string | null,"year": number
                  }
                  Update: {
                    "answer_key_path"?: string | null,"answer_key_section"?: string | null,"banca_id"?: string,"booklet_name"?: string | null,"booklet_path"?: string,"booklet_sha256"?: string,"created_at"?: string,"format"?: Database["public"]['Enums']["question_format"],"hidden"?: boolean,"id"?: string,"official_url"?: string | null,"organization"?: string,"published_at"?: string | null,"role"?: string,"status"?: Database["public"]['Enums']["prior_exam_status"],"updated_at"?: string,"uploaded_by"?: string | null,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "prior_exams_banca_id_fkey"
      columns: ["banca_id"]
isOneToOne: false
      referencedRelation: "bancas"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"ranking_opt_out": boolean,"role": Database["public"]['Enums']["app_role"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id": string,"ranking_opt_out"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"ranking_opt_out"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"question_answers": {
                  Row: {
                    "answered_at": string,"choice": string,"cleared_at": string | null,"correct": boolean | null,"first_attempt": boolean,"id": string,"list_id": string | null,"question_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string,"choice": string,"cleared_at"?: string | null,"correct"?: boolean | null,"first_attempt"?: boolean,"id"?: string,"list_id"?: string | null,"question_id": string,"user_id"?: string
                  }
                  Update: {
                    "answered_at"?: string,"choice"?: string,"cleared_at"?: string | null,"correct"?: boolean | null,"first_attempt"?: boolean,"id"?: string,"list_id"?: string | null,"question_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_answers_list_id_user_id_fkey"
      columns: ["list_id","user_id"]
isOneToOne: false
      referencedRelation: "question_lists"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "question_answers_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_contexts": {
                  Row: {
                    "created_at": string,"has_figure": boolean,"id": string,"page": number | null,"position": number,"prior_exam_id": string,"region": Json | null,"text": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"has_figure"?: boolean,"id"?: string,"page"?: number | null,"position"?: number,"prior_exam_id": string,"region"?: Json | null,"text": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"has_figure"?: boolean,"id"?: string,"page"?: number | null,"position"?: number,"prior_exam_id"?: string,"region"?: Json | null,"text"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_contexts_prior_exam_id_fkey"
      columns: ["prior_exam_id"]
isOneToOne: false
      referencedRelation: "prior_exams"
      referencedColumns: ["id"]
    }
                  ]
                },"question_list_items": {
                  Row: {
                    "list_id": string,"position": number,"question_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "list_id": string,"position"?: number,"question_id": string,"user_id"?: string
                  }
                  Update: {
                    "list_id"?: string,"position"?: number,"question_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_list_items_list_id_user_id_fkey"
      columns: ["list_id","user_id"]
isOneToOne: false
      referencedRelation: "question_lists"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "question_list_items_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_lists": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"source": Json | null,"updated_at": string,"user_exam_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"source"?: Json | null,"updated_at"?: string,"user_exam_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"source"?: Json | null,"updated_at"?: string,"user_exam_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_lists_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"question_marks": {
                  Row: {
                    "difficult": boolean,"favorite": boolean,"note": string | null,"question_id": string,"review": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "difficult"?: boolean,"favorite"?: boolean,"note"?: string | null,"question_id": string,"review"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "difficult"?: boolean,"favorite"?: boolean,"note"?: string | null,"question_id"?: string,"review"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_marks_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_reports": {
                  Row: {
                    "accepted": boolean | null,"created_at": string,"id": string,"question_id": string,"reason": string,"resolved_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted"?: boolean | null,"created_at"?: string,"id"?: string,"question_id": string,"reason": string,"resolved_at"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "accepted"?: boolean | null,"created_at"?: string,"id"?: string,"question_id"?: string,"reason"?: string,"resolved_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_reports_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_stats": {
                  Row: {
                    "difficult": number,"first_answers": number,"first_correct": number,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "difficult"?: number,"first_answers"?: number,"first_correct"?: number,"question_id": string
                  }
                  Update: {
                    "difficult"?: number,"first_answers"?: number,"first_correct"?: number,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_stats_question_id_fkey"
      columns: ["question_id"]
isOneToOne: true
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"questions": {
                  Row: {
                    "ai_basis": string | null,"answer": string | null,"banca_id": string | null,"context_id": string | null,"created_at": string,"created_by": string | null,"difficulty": number | null,"explanation": string | null,"flags": (string)[],"format": Database["public"]['Enums']["question_format"],"has_figure": boolean,"hidden": boolean,"id": string,"number": number | null,"options": NonNullable<Json>,"origin": Database["public"]['Enums']["question_origin"],"owner_id": string | null,"page": number | null,"prior_exam_id": string | null,"proposal_reviewed_at": string | null,"proposal_reviewed_by": string | null,"proposed_at": string | null,"region": Json | null,"review_status": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"search": unknown,"statement": string,"status": Database["public"]['Enums']["question_status"],"status_note": string | null,"subject_id": string | null,"subject_topic_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_basis"?: string | null,"answer"?: string | null,"banca_id"?: string | null,"context_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"difficulty"?: number | null,"explanation"?: string | null,"flags"?: (string)[],"format": Database["public"]['Enums']["question_format"],"has_figure"?: boolean,"hidden"?: boolean,"id"?: string,"number"?: number | null,"options"?: NonNullable<Json>,"origin": Database["public"]['Enums']["question_origin"],"owner_id"?: string | null,"page"?: number | null,"prior_exam_id"?: string | null,"proposal_reviewed_at"?: string | null,"proposal_reviewed_by"?: string | null,"proposed_at"?: string | null,"region"?: Json | null,"review_status"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"search"?: never,"statement": string,"status"?: Database["public"]['Enums']["question_status"],"status_note"?: string | null,"subject_id"?: string | null,"subject_topic_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "ai_basis"?: string | null,"answer"?: string | null,"banca_id"?: string | null,"context_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"difficulty"?: number | null,"explanation"?: string | null,"flags"?: (string)[],"format"?: Database["public"]['Enums']["question_format"],"has_figure"?: boolean,"hidden"?: boolean,"id"?: string,"number"?: number | null,"options"?: NonNullable<Json>,"origin"?: Database["public"]['Enums']["question_origin"],"owner_id"?: string | null,"page"?: number | null,"prior_exam_id"?: string | null,"proposal_reviewed_at"?: string | null,"proposal_reviewed_by"?: string | null,"proposed_at"?: string | null,"region"?: Json | null,"review_status"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"search"?: never,"statement"?: string,"status"?: Database["public"]['Enums']["question_status"],"status_note"?: string | null,"subject_id"?: string | null,"subject_topic_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "questions_banca_id_fkey"
      columns: ["banca_id"]
isOneToOne: false
      referencedRelation: "bancas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "questions_context_id_fkey"
      columns: ["context_id"]
isOneToOne: false
      referencedRelation: "question_contexts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "questions_prior_exam_id_fkey"
      columns: ["prior_exam_id"]
isOneToOne: false
      referencedRelation: "prior_exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "questions_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "questions_subject_topic_id_fkey"
      columns: ["subject_topic_id"]
isOneToOne: false
      referencedRelation: "subject_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"radar_items": {
                  Row: {
                    "area": string | null,"banca": string | null,"closes_at": string | null,"deadline_changes": NonNullable<Json>,"deadline_in_annex": boolean,"edital_url": string | null,"education": (string)[],"exam_id": string | null,"external_id": string,"first_seen_at": string,"hidden": boolean,"id": string,"opens_at": string | null,"organization": string | null,"page_url": string | null,"published_on": string | null,"region": string | null,"registration_url": string | null,"roles": (string)[],"salary_max": number | null,"salary_text": string | null,"source": string,"summary": string | null,"title": string,"uf": string | null,"updated_at": string,"vacancies": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "area"?: string | null,"banca"?: string | null,"closes_at"?: string | null,"deadline_changes"?: NonNullable<Json>,"deadline_in_annex"?: boolean,"edital_url"?: string | null,"education"?: (string)[],"exam_id"?: string | null,"external_id": string,"first_seen_at"?: string,"hidden"?: boolean,"id"?: string,"opens_at"?: string | null,"organization"?: string | null,"page_url"?: string | null,"published_on"?: string | null,"region"?: string | null,"registration_url"?: string | null,"roles"?: (string)[],"salary_max"?: number | null,"salary_text"?: string | null,"source": string,"summary"?: string | null,"title": string,"uf"?: string | null,"updated_at"?: string,"vacancies"?: string | null
                  }
                  Update: {
                    "area"?: string | null,"banca"?: string | null,"closes_at"?: string | null,"deadline_changes"?: NonNullable<Json>,"deadline_in_annex"?: boolean,"edital_url"?: string | null,"education"?: (string)[],"exam_id"?: string | null,"external_id"?: string,"first_seen_at"?: string,"hidden"?: boolean,"id"?: string,"opens_at"?: string | null,"organization"?: string | null,"page_url"?: string | null,"published_on"?: string | null,"region"?: string | null,"registration_url"?: string | null,"roles"?: (string)[],"salary_max"?: number | null,"salary_text"?: string | null,"source"?: string,"summary"?: string | null,"title"?: string,"uf"?: string | null,"updated_at"?: string,"vacancies"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "radar_items_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "radar_items_source_fkey"
      columns: ["source"]
isOneToOne: false
      referencedRelation: "radar_sources"
      referencedColumns: ["source"]
    }
                  ]
                },"radar_saved_filters": {
                  Row: {
                    "created_at": string,"filter": NonNullable<Json>,"id": string,"name": string,"notify": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"filter": NonNullable<Json>,"id"?: string,"name": string,"notify"?: boolean,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"filter"?: NonNullable<Json>,"id"?: string,"name"?: string,"notify"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"radar_sources": {
                  Row: {
                    "item_count": number,"label": string,"last_error": string | null,"last_ok_at": string | null,"last_run_at": string | null,"source": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "item_count"?: number,"label": string,"last_error"?: string | null,"last_ok_at"?: string | null,"last_run_at"?: string | null,"source": string,"url"?: string | null
                  }
                  Update: {
                    "item_count"?: number,"label"?: string,"last_error"?: string | null,"last_ok_at"?: string | null,"last_run_at"?: string | null,"source"?: string,"url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"saved_doubts": {
                  Row: {
                    "answer": string,"created_at": string,"id": string,"question": string,"question_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"created_at"?: string,"id"?: string,"question": string,"question_id": string,"user_id"?: string
                  }
                  Update: {
                    "answer"?: string,"created_at"?: string,"id"?: string,"question"?: string,"question_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_doubts_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_filters": {
                  Row: {
                    "created_at": string,"filter": NonNullable<Json>,"id": string,"name": string,"user_exam_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"filter": NonNullable<Json>,"id"?: string,"name": string,"user_exam_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"filter"?: NonNullable<Json>,"id"?: string,"name"?: string,"user_exam_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_filters_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"schedule_block_topics": {
                  Row: {
                    "block_id": string,"created_at": string,"topic_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id": string,"created_at"?: string,"topic_id": string,"user_id"?: string
                  }
                  Update: {
                    "block_id"?: string,"created_at"?: string,"topic_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_block_topics_block_id_user_id_fkey"
      columns: ["block_id","user_id"]
isOneToOne: false
      referencedRelation: "schedule_blocks"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "schedule_block_topics_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "edital_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"schedule_blocks": {
                  Row: {
                    "created_at": string,"discipline": string,"done_at": string | null,"focus": string | null,"id": string,"list_id": string | null,"position": number,"session_id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"discipline": string,"done_at"?: string | null,"focus"?: string | null,"id"?: string,"list_id"?: string | null,"position"?: number,"session_id": string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"discipline"?: string,"done_at"?: string | null,"focus"?: string | null,"id"?: string,"list_id"?: string | null,"position"?: number,"session_id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_blocks_list_fkey"
      columns: ["list_id","user_id"]
isOneToOne: false
      referencedRelation: "question_lists"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "schedule_blocks_session_id_user_id_fkey"
      columns: ["session_id","user_id"]
isOneToOne: false
      referencedRelation: "schedule_sessions"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"schedule_readings": {
                  Row: {
                    "block_id": string,"created_at": string,"id": string,"material_id": string,"note": string | null,"position": number,"sections": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block_id": string,"created_at"?: string,"id"?: string,"material_id": string,"note"?: string | null,"position"?: number,"sections"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "block_id"?: string,"created_at"?: string,"id"?: string,"material_id"?: string,"note"?: string | null,"position"?: number,"sections"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_readings_block_id_user_id_fkey"
      columns: ["block_id","user_id"]
isOneToOne: false
      referencedRelation: "schedule_blocks"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "schedule_readings_material_id_user_id_fkey"
      columns: ["material_id","user_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"schedule_sessions": {
                  Row: {
                    "created_at": string,"date": string,"id": string,"kind": Database["public"]['Enums']["session_kind"],"schedule_id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date": string,"id"?: string,"kind"?: Database["public"]['Enums']["session_kind"],"schedule_id": string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"date"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["session_kind"],"schedule_id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedule_sessions_schedule_id_user_id_fkey"
      columns: ["schedule_id","user_id"]
isOneToOne: false
      referencedRelation: "schedules"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"schedules": {
                  Row: {
                    "created_at": string,"id": string,"status": Database["public"]['Enums']["schedule_status"],"updated_at": string,"user_exam_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"status"?: Database["public"]['Enums']["schedule_status"],"updated_at"?: string,"user_exam_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"status"?: Database["public"]['Enums']["schedule_status"],"updated_at"?: string,"user_exam_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "schedules_user_exam_id_user_id_fkey"
      columns: ["user_exam_id","user_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"subject_topics": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"subject_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"subject_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"subject_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subject_topics_subject_id_fkey"
      columns: ["subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["id"]
    }
                  ]
                },"subjects": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_exam_materials": {
                  Row: {
                    "created_at": string,"material_id": string,"user_exam_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"material_id": string,"user_exam_id": string
                  }
                  Update: {
                    "created_at"?: string,"material_id"?: string,"user_exam_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_exam_materials_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_exam_materials_user_exam_id_fkey"
      columns: ["user_exam_id"]
isOneToOne: false
      referencedRelation: "user_exams"
      referencedColumns: ["id"]
    }
                  ]
                },"user_exams": {
                  Row: {
                    "catalog_hint_dismissed": string | null,"created_at": string,"exam_id": string,"id": string,"preferences": NonNullable<Json>,"role_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_hint_dismissed"?: string | null,"created_at"?: string,"exam_id": string,"id"?: string,"preferences"?: NonNullable<Json>,"role_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "catalog_hint_dismissed"?: string | null,"created_at"?: string,"exam_id"?: string,"id"?: string,"preferences"?: NonNullable<Json>,"role_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_exams_catalog_hint_dismissed_fkey"
      columns: ["catalog_hint_dismissed"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_exams_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_exams_role_id_exam_id_fkey"
      columns: ["role_id","exam_id"]
isOneToOne: false
      referencedRelation: "exam_roles"
      referencedColumns: ["id","exam_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_private_exams":
{ Args: Record<PropertyKey, never>; Returns: {
              "banca": string,"catalog_id": string,"catalog_same_edital": boolean,"catalog_title": string,"created_at": string,"created_by": string,"edital_sha256": string,"has_edital": boolean,"id": string,"match_key": string,"members": number,"notified_at": string,"organization": string,"pending_request_id": string,"roles": number,"title": string
            }[]
                           },
"ai_month":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"apply_schedule_plan":
{ Args: { "p_plan": Json,"p_schedule_id": string }; Returns: undefined
                           },
"can_edit_exam":
{ Args: { "target": string }; Returns: boolean
                           },
"can_edit_prior_exam":
{ Args: { "target": string }; Returns: boolean
                           },
"can_read_exam":
{ Args: { "target": string }; Returns: boolean
                           },
"catalog_matches":
{ Args: { "p_exam": string }; Returns: {
              "id": string,"organization": string,"same_edital": boolean,"title": string
            }[]
                           },
"delete_stale_ai_jobs":
{ Args: { "max_age"?: string }; Returns: number
                           },
"delete_unlinked_retired_topics":
{ Args: { "topic_ids"?: (string)[] }; Returns: number
                           },
"display_names":
{ Args: { "user_ids": (string)[] }; Returns: {
              "display_name": string,"id": string
            }[]
                           },
"ensure_banca":
{ Args: { "banca_name": string }; Returns: string
                           },
"ensure_subject":
{ Args: { "subject_name": string }; Returns: string
                           },
"ensure_subject_topic":
{ Args: { "target_subject": string,"topic_name": string }; Returns: string
                           },
"error_notebook":
{ Args: Record<PropertyKey, never>; Returns: {
              "last_answered_at": string,"pending": boolean,"question_id": string,"wrong_count": number
            }[]
                           },
"exam_match_key":
{ Args: { "p_organization": string,"p_title": string }; Returns: string
                           },
"finish_mock_exam":
{ Args: { "target": string }; Returns: undefined
                           },
"fold_text":
{ Args: { "value": string }; Returns: string
                           },
"forum_thread_page":
{ Args: { "page_offset"?: number,"page_size"?: number,"role_filter"?: string,"sort"?: string,"target_exam": string,"target_question": string }; Returns: {
              "id": string,"last_activity": string,"total": number
            }[]
                           },
"grade_mock_exam_items":
{ Args: { "target": string }; Returns: undefined
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"match_text":
{ Args: { "p_text": string }; Returns: string
                           },
"mock_exam_open":
{ Args: { "target": string }; Returns: boolean
                           },
"notify":
{ Args: { "p_body": string,"p_dedupe"?: string,"p_href": string,"p_kind": string,"p_title": string,"p_user": string }; Returns: undefined
                           },
"orphan_uploads":
{ Args: { "max_rows"?: number,"min_age"?: string }; Returns: {
              "bucket_id": string,"name": string
            }[]
                           },
"prior_exam_question_counts":
{ Args: { "exam_ids": (string)[] }; Returns: {
              "prior_exam_id": string,"questions": number
            }[]
                           },
"publish_edital_version":
{ Args: { "target": string,"version_changes": Json }; Returns: number
                           },
"question_answer_key":
{ Args: { "question_ids": (string)[] }; Returns: {
              "answer": string,"explanation": string,"question_id": string
            }[]
                           },
"ranking":
{ Args: { "kind": string,"max_rows"?: number,"min_answers"?: number }; Returns: {
              "accuracy": number,"answered": number,"correct": number,"display_name": string,"is_me": boolean,"listed": boolean,"place": number
            }[]
                           },
"ranking_season":
{ Args: { "moment"?: string }; Returns: {
              "ends_at": string,"starts_at": string
            }[]
                           },
"record_ai_usage":
{ Args: { "p_input": number,"p_output": number,"p_user": string }; Returns: undefined
                           },
"remove_edital_topics":
{ Args: { "topic_ids": (string)[] }; Returns: undefined
                           },
"review_ineditas":
{ Args: { "approve": boolean,"question_ids": (string)[] }; Returns: number
                           },
"review_question_proposal":
{ Args: { "accept": boolean,"question_id": string,"seen_updated_at": string }; Returns: boolean
                           },
"role_exam":
{ Args: { "target": string }; Returns: string
                           },
"save_material_version":
{ Args: { "p_author"?: Database["public"]['Enums']["content_author"],"p_content": string,"p_material_id": string }; Returns: number
                           },
"search_questions":
{ Args: { "f": Json,"page_offset"?: number,"page_size"?: number }; Returns: {
              "id": string,"total": number
            }[]
                           },
"set_inedita_review":
{ Args: { "from_status": string,"question_ids": (string)[],"to_status": string }; Returns: number
                           },
"start_mock_exam":
{ Args: { "target": string }; Returns: string
                           },
"tables_without_rls":
{ Args: Record<PropertyKey, never>; Returns: {
              "table_name": string
            }[]
                           }
          }
          Enums: {
            "ai_job_status": "running"|"done"|"failed","ai_proposal_status": "pending"|"accepted"|"rejected","app_role": "user"|"admin","content_author": "user"|"ai","material_kind": "markdown"|"pdf"|"link"|"note","prior_exam_status": "review"|"published","question_format": "multiple_choice"|"true_false","question_origin": "original"|"ai"|"manual"|"community","question_status": "valid"|"annulled"|"outdated","schedule_status": "draft"|"active","session_kind": "study"|"mock"|"review"|"rest"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "ai_job_status": ["running", "done", "failed"],"ai_proposal_status": ["pending", "accepted", "rejected"],"app_role": ["user", "admin"],"content_author": ["user", "ai"],"material_kind": ["markdown", "pdf", "link", "note"],"prior_exam_status": ["review", "published"],"question_format": ["multiple_choice", "true_false"],"question_origin": ["original", "ai", "manual", "community"],"question_status": ["valid", "annulled", "outdated"],"schedule_status": ["draft", "active"],"session_kind": ["study", "mock", "review", "rest"]
          }
        }
} as const
