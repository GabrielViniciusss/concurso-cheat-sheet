
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "bancas": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"website"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"edital_topics": {
                  Row: {
                    "created_at": string,"discipline": string,"id": string,"position": number,"role_id": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"discipline": string,"id"?: string,"position"?: number,"role_id": string,"text": string
                  }
                  Update: {
                    "created_at"?: string,"discipline"?: string,"id"?: string,"position"?: number,"role_id"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "edital_topics_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "exam_roles"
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
                    "banca_id": string | null,"created_at": string,"created_by": string | null,"edital_path": string | null,"edital_version": number,"exam_date": string | null,"id": string,"is_public": boolean,"official_url": string | null,"organization": string | null,"registration_end": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "banca_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"edital_path"?: string | null,"edital_version"?: number,"exam_date"?: string | null,"id"?: string,"is_public"?: boolean,"official_url"?: string | null,"organization"?: string | null,"registration_end"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "banca_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"edital_path"?: string | null,"edital_version"?: number,"exam_date"?: string | null,"id"?: string,"is_public"?: boolean,"official_url"?: string | null,"organization"?: string | null,"registration_end"?: string | null,"title"?: string,"updated_at"?: string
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
                    "ai_generated": boolean,"content": string | null,"created_at": string,"current_version": number,"file_path": string | null,"file_size": number | null,"id": string,"kind": Database["public"]['Enums']["material_kind"],"owner_id": string,"reviewed": boolean,"source_material_id": string | null,"title": string,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_generated"?: boolean,"content"?: string | null,"created_at"?: string,"current_version"?: number,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["material_kind"],"owner_id"?: string,"reviewed"?: boolean,"source_material_id"?: string | null,"title": string,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "ai_generated"?: boolean,"content"?: string | null,"created_at"?: string,"current_version"?: number,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["material_kind"],"owner_id"?: string,"reviewed"?: boolean,"source_material_id"?: string | null,"title"?: string,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "materials_source_material_id_fkey"
      columns: ["source_material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"role": Database["public"]['Enums']["app_role"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id": string,"role"?: Database["public"]['Enums']["app_role"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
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
                    "created_at": string,"discipline": string,"done_at": string | null,"focus": string | null,"id": string,"position": number,"session_id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"discipline": string,"done_at"?: string | null,"focus"?: string | null,"id"?: string,"position"?: number,"session_id": string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"discipline"?: string,"done_at"?: string | null,"focus"?: string | null,"id"?: string,"position"?: number,"session_id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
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
                    "created_at": string,"exam_id": string,"id": string,"preferences": NonNullable<Json>,"role_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exam_id": string,"id"?: string,"preferences"?: NonNullable<Json>,"role_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"exam_id"?: string,"id"?: string,"preferences"?: NonNullable<Json>,"role_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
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
            "apply_schedule_plan":
{ Args: { "p_plan": Json,"p_schedule_id": string }; Returns: undefined
                           },
"can_edit_exam":
{ Args: { "target": string }; Returns: boolean
                           },
"can_read_exam":
{ Args: { "target": string }; Returns: boolean
                           },
"display_names":
{ Args: { "user_ids": (string)[] }; Returns: {
              "display_name": string,"id": string
            }[]
                           },
"ensure_banca":
{ Args: { "banca_name": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"orphan_uploads":
{ Args: { "max_rows"?: number,"min_age"?: string }; Returns: {
              "bucket_id": string,"name": string
            }[]
                           },
"role_exam":
{ Args: { "target": string }; Returns: string
                           },
"save_material_version":
{ Args: { "p_author"?: Database["public"]['Enums']["content_author"],"p_content": string,"p_material_id": string }; Returns: number
                           },
"tables_without_rls":
{ Args: Record<PropertyKey, never>; Returns: {
              "table_name": string
            }[]
                           }
          }
          Enums: {
            "app_role": "user"|"admin","content_author": "user"|"ai","material_kind": "markdown"|"pdf"|"link"|"note","schedule_status": "draft"|"active","session_kind": "study"|"mock"|"review"|"rest"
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
            "app_role": ["user", "admin"],"content_author": ["user", "ai"],"material_kind": ["markdown", "pdf", "link", "note"],"schedule_status": ["draft", "active"],"session_kind": ["study", "mock", "review", "rest"]
          }
        }
} as const
