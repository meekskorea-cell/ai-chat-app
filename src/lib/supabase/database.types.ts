export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      app_devices: {
        Row: {
          active_room_id: string | null;
          created_at: string;
          enabled_mcp_server_ids: Json;
          id: string;
          updated_at: string;
        };
        Insert: {
          active_room_id?: string | null;
          created_at?: string;
          enabled_mcp_server_ids?: Json;
          id: string;
          updated_at?: string;
        };
        Update: {
          active_room_id?: string | null;
          created_at?: string;
          enabled_mcp_server_ids?: Json;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          role: string;
          room_id: string;
          tool_invocations: Json | null;
        };
        Insert: {
          content?: string;
          created_at?: string;
          id: string;
          role: string;
          room_id: string;
          tool_invocations?: Json | null;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: string;
          role?: string;
          room_id?: string;
          tool_invocations?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "chat_messages_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "chat_rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_rooms: {
        Row: {
          created_at: string;
          device_id: string;
          id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          device_id: string;
          id: string;
          title?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          device_id?: string;
          id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_rooms_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "app_devices";
            referencedColumns: ["id"];
          },
        ];
      };
      mcp_servers: {
        Row: {
          args: Json | null;
          command: string | null;
          created_at: string;
          device_id: string;
          env: Json | null;
          headers: Json | null;
          id: string;
          name: string;
          sort_order: number;
          transport: string;
          updated_at: string;
          url: string | null;
        };
        Insert: {
          args?: Json | null;
          command?: string | null;
          created_at?: string;
          device_id: string;
          env?: Json | null;
          headers?: Json | null;
          id: string;
          name: string;
          sort_order?: number;
          transport: string;
          updated_at?: string;
          url?: string | null;
        };
        Update: {
          args?: Json | null;
          command?: string | null;
          created_at?: string;
          device_id?: string;
          env?: Json | null;
          headers?: Json | null;
          id?: string;
          name?: string;
          sort_order?: number;
          transport?: string;
          updated_at?: string;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "mcp_servers_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "app_devices";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
