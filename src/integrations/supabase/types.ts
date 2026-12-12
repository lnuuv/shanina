export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          area: string | null
          city: string | null
          created_at: string
          id: string
          instructions: string | null
          is_default: boolean
          label: string | null
          latitude: number | null
          line1: string
          longitude: number | null
          user_id: string
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          city?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          is_default?: boolean
          label?: string | null
          latitude?: number | null
          line1: string
          longitude?: number | null
          user_id: string
          zone_id?: string | null
        }
        Update: {
          area?: string | null
          city?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          is_default?: boolean
          label?: string | null
          latitude?: number | null
          line1?: string
          longitude?: number | null
          user_id?: string
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "addresses_zone_fk"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "delivery_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: number
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description_ar: string
          description_en: string
          id: string
          image_path: string | null
          is_active: boolean
          is_demo: boolean
          name_ar: string
          name_en: string
          slug: string
          sort_order: number
          visual: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description_ar?: string
          description_en?: string
          id?: string
          image_path?: string | null
          is_active?: boolean
          is_demo?: boolean
          name_ar: string
          name_en: string
          slug: string
          sort_order?: number
          visual?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description_ar?: string
          description_en?: string
          id?: string
          image_path?: string | null
          is_active?: boolean
          is_demo?: boolean
          name_ar?: string
          name_en?: string
          slug?: string
          sort_order?: number
          visual?: NonNullable<Json>
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_demo: boolean
          phone: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          is_demo?: boolean
          phone: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_demo?: boolean
          phone?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      delivery_zones: {
        Row: {
          areas: string[]
          estimated_minutes: number | null
          fee: number
          free_delivery_over: number | null
          id: string
          is_active: boolean
          is_demo: boolean
          min_order: number
          name_ar: string
          name_en: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          areas?: string[]
          estimated_minutes?: number | null
          fee?: number
          free_delivery_over?: number | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          min_order?: number
          name_ar: string
          name_en: string
          sort_order?: number
        }
        Update: {
          areas?: string[]
          estimated_minutes?: number | null
          fee?: number
          free_delivery_over?: number | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          min_order?: number
          name_ar?: string
          name_en?: string
          sort_order?: number
        }
        Relationships: []
      }
      discount_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string | null
          id: string
          is_active: boolean
          is_public: boolean
          max_uses: number | null
          max_uses_per_customer: number | null
          min_order: number
          order_types: string[] | null
          promo_title_ar: string | null
          promo_title_en: string | null
          starts_at: string | null
          type: Database["public"]["Enums"]["discount_type"]
          used_count: number
          value: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_uses?: number | null
          max_uses_per_customer?: number | null
          min_order?: number
          order_types?: string[] | null
          promo_title_ar?: string | null
          promo_title_en?: string | null
          starts_at?: string | null
          type: Database["public"]["Enums"]["discount_type"]
          used_count?: number
          value: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_uses?: number | null
          max_uses_per_customer?: number | null
          min_order?: number
          order_types?: string[] | null
          promo_title_ar?: string | null
          promo_title_en?: string | null
          starts_at?: string | null
          type?: Database["public"]["Enums"]["discount_type"]
          used_count?: number
          value?: number
        }
        Relationships: []
      }
      inventory: {
        Row: {
          default_shelf_life_days: number | null
          expiry_alert_days: number | null
          id: string
          last_cost: number | null
          low_stock_threshold: number
          min_sale_shelf_days: number
          product_id: string
          quantity: number
          track_batches: boolean
          track_stock: boolean
          unit: string
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          default_shelf_life_days?: number | null
          expiry_alert_days?: number | null
          id?: string
          last_cost?: number | null
          low_stock_threshold?: number
          min_sale_shelf_days?: number
          product_id: string
          quantity?: number
          track_batches?: boolean
          track_stock?: boolean
          unit?: string
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          default_shelf_life_days?: number | null
          expiry_alert_days?: number | null
          id?: string
          last_cost?: number | null
          low_stock_threshold?: number
          min_sale_shelf_days?: number
          product_id?: string
          quantity?: number
          track_batches?: boolean
          track_stock?: boolean
          unit?: string
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_batches: {
        Row: {
          blocked_reason: string | null
          created_at: string
          expiry_date: string | null
          id: string
          initial_quantity: number
          inventory_id: string
          is_blocked: boolean
          lot_number: string
          notes: string | null
          production_date: string | null
          quantity: number
          received_at: string
          supplier_id: string | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          blocked_reason?: string | null
          created_at?: string
          expiry_date?: string | null
          id?: string
          initial_quantity?: number
          inventory_id: string
          is_blocked?: boolean
          lot_number: string
          notes?: string | null
          production_date?: string | null
          quantity?: number
          received_at?: string
          supplier_id?: string | null
          unit_cost?: number | null
        }
        Update: {
          blocked_reason?: string | null
          created_at?: string
          expiry_date?: string | null
          id?: string
          initial_quantity?: number
          inventory_id?: string
          is_blocked?: boolean
          lot_number?: string
          notes?: string | null
          production_date?: string | null
          quantity?: number
          received_at?: string
          supplier_id?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_batches_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_batches_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_batches_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_batches_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_batches_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transactions: {
        Row: {
          balance_after: number | null
          batch_id: string | null
          created_at: string
          created_by: string | null
          id: number
          inventory_id: string
          order_id: string | null
          order_item_id: string | null
          order_return_id: string | null
          purchase_receipt_id: string | null
          quantity: number
          reason: string | null
          source: string
          type: Database["public"]["Enums"]["stock_txn_type"]
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          balance_after?: number | null
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          inventory_id: string
          order_id?: string | null
          order_item_id?: string | null
          order_return_id?: string | null
          purchase_receipt_id?: string | null
          quantity: number
          reason?: string | null
          source?: string
          type: Database["public"]["Enums"]["stock_txn_type"]
          unit_cost?: number | null
        }
        Update: {
          balance_after?: number | null
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          inventory_id?: string
          order_id?: string | null
          order_item_id?: string | null
          order_return_id?: string | null
          purchase_receipt_id?: string | null
          quantity?: number
          reason?: string | null
          source?: string
          type?: Database["public"]["Enums"]["stock_txn_type"]
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["batch_id"]
          },
          {
            foreignKeyName: "inventory_transactions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["batch_id"]
          },
          {
            foreignKeyName: "inventory_transactions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "inventory_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_order_return_id_fkey"
            columns: ["order_return_id"]
            isOneToOne: false
            referencedRelation: "order_returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_purchase_receipt_id_fkey"
            columns: ["purchase_receipt_id"]
            isOneToOne: false
            referencedRelation: "purchase_receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      job_runs: {
        Row: {
          error: string | null
          finished_at: string | null
          id: number
          job: string
          ok: boolean | null
          result: Json | null
          run_by: string | null
          source: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: never
          job: string
          ok?: boolean | null
          result?: Json | null
          run_by?: string | null
          source: string
          started_at?: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: never
          job?: string
          ok?: boolean | null
          result?: Json | null
          run_by?: string | null
          source?: string
          started_at?: string
        }
        Relationships: []
      }
      migration_identities: {
        Row: {
          auth_user_id: string | null
          email: string
          original_user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          email: string
          original_user_id: string
          verified_at?: string | null
        }
        Update: {
          auth_user_id?: string | null
          email?: string
          original_user_id?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      newsletter_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          locale: string
          unsubscribe_token: string
          unsubscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          locale?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          locale?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      option_groups: {
        Row: {
          id: string
          key: string
          max_select: number | null
          min_select: number
          name_ar: string
          name_en: string
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          max_select?: number | null
          min_select?: number
          name_ar: string
          name_en: string
          product_id: string
          sort_order?: number
        }
        Update: {
          id?: string
          key?: string
          max_select?: number | null
          min_select?: number
          name_ar?: string
          name_en?: string
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "option_groups_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_options: {
        Row: {
          group_name_ar: string
          group_name_en: string
          id: string
          name_ar: string
          name_en: string
          option_id: string | null
          order_item_id: string
          price_delta: number
        }
        ComputedFields: never
        Insert: {
          group_name_ar: string
          group_name_en: string
          id?: string
          name_ar: string
          name_en: string
          option_id?: string | null
          order_item_id: string
          price_delta?: number
        }
        Update: {
          group_name_ar?: string
          group_name_en?: string
          id?: string
          name_ar?: string
          name_en?: string
          option_id?: string | null
          order_item_id?: string
          price_delta?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_item_options_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "product_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_options_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          inventory_id: string | null
          line_total: number | null
          order_id: string
          product_id: string | null
          product_name_ar: string
          product_name_en: string
          quantity: number
          returned_quantity: number
          unit_price: number
          variant_id: string | null
          variant_name_ar: string | null
          variant_name_en: string | null
          weight_grams: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          inventory_id?: string | null
          line_total?: never
          order_id: string
          product_id?: string | null
          product_name_ar: string
          product_name_en: string
          quantity: number
          returned_quantity?: number
          unit_price: number
          variant_id?: string | null
          variant_name_ar?: string | null
          variant_name_en?: string | null
          weight_grams?: number | null
        }
        Update: {
          id?: string
          inventory_id?: string | null
          line_total?: never
          order_id?: string
          product_id?: string | null
          product_name_ar?: string
          product_name_en?: string
          quantity?: number
          returned_quantity?: number
          unit_price?: number
          variant_id?: string | null
          variant_name_ar?: string | null
          variant_name_en?: string | null
          weight_grams?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_inventory_fk"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "order_items_inventory_fk"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_inventory_fk"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "order_items_inventory_fk"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          order_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_return_items: {
        Row: {
          condition: Database["public"]["Enums"]["return_condition"]
          id: string
          order_item_id: string
          quantity: number
          restocked_quantity: number
          return_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          condition: Database["public"]["Enums"]["return_condition"]
          id?: string
          order_item_id: string
          quantity: number
          restocked_quantity?: number
          return_id: string
          unit_price: number
        }
        Update: {
          condition?: Database["public"]["Enums"]["return_condition"]
          id?: string
          order_item_id?: string
          quantity?: number
          restocked_quantity?: number
          return_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_return_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "order_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      order_returns: {
        Row: {
          client_request_id: string | null
          created_at: string
          created_by: string | null
          goods_value: number
          id: string
          is_full_return: boolean
          notes: string | null
          order_id: string
          reason: string
          reference: string
        }
        ComputedFields: never
        Insert: {
          client_request_id?: string | null
          created_at?: string
          created_by?: string | null
          goods_value?: number
          id?: string
          is_full_return?: boolean
          notes?: string | null
          order_id: string
          reason: string
          reference: string
        }
        Update: {
          client_request_id?: string | null
          created_at?: string
          created_by?: string | null
          goods_value?: number
          id?: string
          is_full_return?: boolean
          notes?: string | null
          order_id?: string
          reason?: string
          reference?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          from_status: string | null
          id: number
          note: string | null
          order_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: never
          note?: string | null
          order_id: string
          status: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          from_status?: string | null
          id?: never
          note?: string | null
          order_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_transitions: {
        Row: {
          from_status: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          from_status: string
          to_status: string
        }
        Update: {
          from_status?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_transitions_from_status_fkey"
            columns: ["from_status"]
            isOneToOne: false
            referencedRelation: "order_statuses"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "order_status_transitions_to_status_fkey"
            columns: ["to_status"]
            isOneToOne: false
            referencedRelation: "order_statuses"
            referencedColumns: ["key"]
          },
        ]
      }
      order_statuses: {
        Row: {
          is_cancelled: boolean
          is_final: boolean
          is_initial: boolean
          key: string
          name_ar: string
          name_en: string
          set_by_system: boolean
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          is_cancelled?: boolean
          is_final?: boolean
          is_initial?: boolean
          key: string
          name_ar: string
          name_en: string
          set_by_system?: boolean
          sort_order?: number
        }
        Update: {
          is_cancelled?: boolean
          is_final?: boolean
          is_initial?: boolean
          key?: string
          name_ar?: string
          name_en?: string
          set_by_system?: boolean
          sort_order?: number
        }
        Relationships: []
      }
      order_types: {
        Row: {
          allows_schedule: boolean
          fee: number
          is_enabled: boolean
          key: string
          min_order: number
          name_ar: string
          name_en: string
          needs_address: boolean
          requires_schedule: boolean
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          allows_schedule?: boolean
          fee?: number
          is_enabled?: boolean
          key: string
          min_order?: number
          name_ar: string
          name_en: string
          needs_address?: boolean
          requires_schedule?: boolean
          sort_order?: number
        }
        Update: {
          allows_schedule?: boolean
          fee?: number
          is_enabled?: boolean
          key?: string
          min_order?: number
          name_ar?: string
          name_en?: string
          needs_address?: boolean
          requires_schedule?: boolean
          sort_order?: number
        }
        Relationships: []
      }
      orders: {
        Row: {
          cancel_reason: string | null
          cancelled_at: string | null
          client_request_id: string | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_id: string
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivery_address: string | null
          delivery_area: string | null
          delivery_directions: string | null
          discount_code_id: string | null
          discount_total: number
          fee_total: number
          id: string
          is_demo: boolean
          notes: string | null
          order_type: string
          reference: string
          returned_total: number
          scheduled_for: string | null
          status: string
          subtotal: number
          tax_total: number
          total: number
          updated_at: string
          user_id: string | null
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          client_request_id?: string | null
          created_at?: string
          currency: string
          customer_email?: string | null
          customer_id: string
          customer_name: string
          customer_phone: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_area?: string | null
          delivery_directions?: string | null
          discount_code_id?: string | null
          discount_total?: number
          fee_total?: number
          id?: string
          is_demo?: boolean
          notes?: string | null
          order_type: string
          reference: string
          returned_total?: number
          scheduled_for?: string | null
          status: string
          subtotal?: number
          tax_total?: number
          total?: number
          updated_at?: string
          user_id?: string | null
          zone_id?: string | null
        }
        Update: {
          cancel_reason?: string | null
          cancelled_at?: string | null
          client_request_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_id?: string
          customer_name?: string
          customer_phone?: string
          delivered_at?: string | null
          delivery_address?: string | null
          delivery_area?: string | null
          delivery_directions?: string | null
          discount_code_id?: string | null
          discount_total?: number
          fee_total?: number
          id?: string
          is_demo?: boolean
          notes?: string | null
          order_type?: string
          reference?: string
          returned_total?: number
          scheduled_for?: string | null
          status?: string
          subtotal?: number
          tax_total?: number
          total?: number
          updated_at?: string
          user_id?: string | null
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_discount_code_id_fkey"
            columns: ["discount_code_id"]
            isOneToOne: false
            referencedRelation: "discount_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_order_type_fkey"
            columns: ["order_type"]
            isOneToOne: false
            referencedRelation: "order_types"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "orders_status_fkey"
            columns: ["status"]
            isOneToOne: false
            referencedRelation: "order_statuses"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "orders_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "delivery_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          failure_reason: string | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          paid_at: string | null
          provider: string | null
          provider_payload: Json | null
          status: Database["public"]["Enums"]["payment_status"]
          transaction_ref: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          failure_reason?: string | null
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          paid_at?: string | null
          provider?: string | null
          provider_payload?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          transaction_ref?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          failure_reason?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          order_id?: string
          paid_at?: string | null
          provider?: string | null
          provider_payload?: Json | null
          status?: Database["public"]["Enums"]["payment_status"]
          transaction_ref?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_options: {
        Row: {
          group_id: string
          id: string
          is_available: boolean
          is_default: boolean
          name_ar: string
          name_en: string
          price_delta: number
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          is_available?: boolean
          is_default?: boolean
          name_ar: string
          name_en: string
          price_delta?: number
          sort_order?: number
        }
        Update: {
          group_id?: string
          id?: string
          is_available?: boolean
          is_default?: boolean
          name_ar?: string
          name_en?: string
          price_delta?: number
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_options_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "option_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          id: string
          image_path: string | null
          is_available: boolean
          is_default: boolean
          name_ar: string
          name_en: string
          price_delta: number
          product_id: string
          sku: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          image_path?: string | null
          is_available?: boolean
          is_default?: boolean
          name_ar: string
          name_en: string
          price_delta?: number
          product_id: string
          sku?: string | null
          sort_order?: number
        }
        Update: {
          id?: string
          image_path?: string | null
          is_available?: boolean
          is_default?: boolean
          name_ar?: string
          name_en?: string
          price_delta?: number
          product_id?: string
          sku?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          attributes: NonNullable<Json>
          base_price: number
          category_id: string
          compare_at_price: number | null
          created_at: string
          description_ar: string
          description_en: string
          gallery: string[]
          id: string
          image_path: string | null
          is_active: boolean
          is_available: boolean
          is_demo: boolean
          is_featured: boolean
          name_ar: string
          name_en: string
          sku: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attributes?: NonNullable<Json>
          base_price: number
          category_id: string
          compare_at_price?: number | null
          created_at?: string
          description_ar?: string
          description_en?: string
          gallery?: string[]
          id?: string
          image_path?: string | null
          is_active?: boolean
          is_available?: boolean
          is_demo?: boolean
          is_featured?: boolean
          name_ar: string
          name_en: string
          sku?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          attributes?: NonNullable<Json>
          base_price?: number
          category_id?: string
          compare_at_price?: number | null
          created_at?: string
          description_ar?: string
          description_en?: string
          gallery?: string[]
          id?: string
          image_path?: string | null
          is_active?: boolean
          is_available?: boolean
          is_demo?: boolean
          is_featured?: boolean
          name_ar?: string
          name_en?: string
          sku?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          preferred_language: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          preferred_language?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          preferred_language?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          id: string
          inventory_id: string
          line_total: number | null
          notes: string | null
          purchase_order_id: string
          quantity_ordered: number
          quantity_received: number
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          inventory_id: string
          line_total?: never
          notes?: string | null
          purchase_order_id: string
          quantity_ordered: number
          quantity_received?: number
          unit_cost: number
        }
        Update: {
          id?: string
          inventory_id?: string
          line_total?: never
          notes?: string | null
          purchase_order_id?: string
          quantity_ordered?: number
          quantity_received?: number
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "purchase_order_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "purchase_order_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          expected_date: string | null
          id: string
          notes: string | null
          order_date: string
          reference: string
          shipping_cost: number
          status: string
          subtotal: number
          supplier_id: string
          tax_total: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency: string
          expected_date?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          reference: string
          shipping_cost?: number
          status?: string
          subtotal?: number
          supplier_id: string
          tax_total?: number
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_date?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          reference?: string
          shipping_cost?: number
          status?: string
          subtotal?: number
          supplier_id?: string
          tax_total?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_receipt_items: {
        Row: {
          batch_id: string | null
          id: string
          inventory_id: string
          po_item_id: string | null
          quantity: number
          quantity_rejected: number
          receipt_id: string
          rejection_reason: string | null
          unit_cost: number
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          id?: string
          inventory_id: string
          po_item_id?: string | null
          quantity: number
          quantity_rejected?: number
          receipt_id: string
          rejection_reason?: string | null
          unit_cost: number
        }
        Update: {
          batch_id?: string | null
          id?: string
          inventory_id?: string
          po_item_id?: string | null
          quantity?: number
          quantity_rejected?: number
          receipt_id?: string
          rejection_reason?: string | null
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_receipt_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["batch_id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["batch_id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_po_item_id_fkey"
            columns: ["po_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "purchase_receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_receipts: {
        Row: {
          id: string
          invoice_number: string | null
          notes: string | null
          purchase_order_id: string | null
          received_at: string
          received_by: string | null
          reference: string
          supplier_id: string
          total_cost: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          invoice_number?: string | null
          notes?: string | null
          purchase_order_id?: string | null
          received_at?: string
          received_by?: string | null
          reference: string
          supplier_id: string
          total_cost?: number
        }
        Update: {
          id?: string
          invoice_number?: string | null
          notes?: string | null
          purchase_order_id?: string | null
          received_at?: string
          received_by?: string | null
          reference?: string
          supplier_id?: string
          total_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_receipts_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          hits: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits?: number
          key: string
          window_start?: string
        }
        Update: {
          bucket?: string
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      refunds: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          processed_at: string | null
          processed_by: string | null
          reason: string
          reference: string | null
          return_id: string | null
          status: Database["public"]["Enums"]["refund_status"]
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          order_id: string
          processed_at?: string | null
          processed_by?: string | null
          reason: string
          reference?: string | null
          return_id?: string | null
          status?: Database["public"]["Enums"]["refund_status"]
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          order_id?: string
          processed_at?: string | null
          processed_by?: string | null
          reason?: string
          reference?: string | null
          return_id?: string | null
          status?: Database["public"]["Enums"]["refund_status"]
        }
        Relationships: [
          {
            foreignKeyName: "refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "batch_trace"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refunds_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "order_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      store_settings: {
        Row: {
          is_public: boolean
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          is_public?: boolean
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          is_public?: boolean
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      supplier_items: {
        Row: {
          default_cost: number | null
          inventory_id: string
          is_preferred: boolean
          supplier_id: string
          supplier_sku: string | null
        }
        ComputedFields: never
        Insert: {
          default_cost?: number | null
          inventory_id: string
          is_preferred?: boolean
          supplier_id: string
          supplier_sku?: string | null
        }
        Update: {
          default_cost?: number | null
          inventory_id?: string
          is_preferred?: boolean
          supplier_id?: string
          supplier_sku?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "supplier_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "supplier_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "supplier_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "supplier_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          is_demo: boolean
          name: string
          notes: string | null
          payment_terms_days: number | null
          phone: string | null
          tax_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          name: string
          notes?: string | null
          payment_terms_days?: number | null
          phone?: string | null
          tax_number?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          name?: string
          notes?: string | null
          payment_terms_days?: number | null
          phone?: string | null
          tax_number?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      batch_trace: {
        Row: {
          batch_id: string | null
          customer_name: string | null
          customer_phone: string | null
          lot_number: string | null
          name_ar: string | null
          name_en: string | null
          order_id: string | null
          order_reference: string | null
          ordered_at: string | null
          quantity: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      expiring_batches: {
        Row: {
          batch_id: string | null
          days_left: number | null
          expiry_date: string | null
          inventory_id: string | null
          is_blocked: boolean | null
          kind: string | null
          lot_number: string | null
          name_ar: string | null
          name_en: string | null
          production_date: string | null
          quantity: number | null
          state: string | null
          unit: string | null
          value_at_risk: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      low_stock: {
        Row: {
          inventory_id: string | null
          kind: string | null
          last_cost: number | null
          low_stock_threshold: number | null
          name_ar: string | null
          name_en: string | null
          product_id: string | null
          quantity: number | null
          sellable_quantity: number | null
          sku: string | null
          stock_value: number | null
          track_batches: boolean | null
          track_stock: boolean | null
          unit: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          inventory_id: string | null
          kind: string | null
          last_cost: number | null
          low_stock_threshold: number | null
          name_ar: string | null
          name_en: string | null
          product_id: string | null
          quantity: number | null
          sellable_quantity: number | null
          sku: string | null
          stock_value: number | null
          track_batches: boolean | null
          track_stock: boolean | null
          unit: string | null
          variant_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movement_summary: {
        Row: {
          day: string | null
          inventory_id: string | null
          name_ar: string | null
          name_en: string | null
          quantity: number | null
          type: Database["public"]["Enums"]["stock_txn_type"] | null
          value: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "expiring_batches"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "low_stock"
            referencedColumns: ["inventory_id"]
          },
          {
            foreignKeyName: "inventory_transactions_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["inventory_id"]
          },
        ]
      }
    }
    Functions: {
      add_order_note: {
        Args: { p_body: string; p_order_id: string }
        Returns: string
      }
      add_stock_batch: {
        Args: {
          p_expiry_date?: string
          p_inventory_id: string
          p_lot_number?: string
          p_production_date?: string
          p_quantity: number
          p_reason?: string
          p_type?: Database["public"]["Enums"]["stock_txn_type"]
          p_unit_cost?: number
        }
        Returns: string
      }
      adjust_stock: {
        Args: {
          p_batch_id?: string
          p_inventory_id: string
          p_quantity: number
          p_reason: string
          p_type: Database["public"]["Enums"]["stock_txn_type"]
          p_unit_cost?: number
        }
        Returns: number
      }
      admin_analytics: { Args: { p_from: string; p_to: string }; Returns: Json }
      admin_audit_log: { Args: { p?: Json }; Returns: Json }
      admin_categories: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_customer: { Args: { p_id: string }; Returns: Json }
      admin_customers: { Args: { p?: Json }; Returns: Json }
      admin_delivery: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_discounts: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_inventory: { Args: { p?: Json }; Returns: Json }
      admin_inventory_item: { Args: { p_id: string }; Returns: Json }
      admin_newsletter: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_order: { Args: { p_id: string }; Returns: Json }
      admin_orders: { Args: { p?: Json }; Returns: Json }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_product: { Args: { p_id: string }; Returns: Json }
      admin_products: { Args: { p?: Json }; Returns: Json }
      admin_purchase_order: { Args: { p_id: string }; Returns: Json }
      admin_purchase_orders: { Args: { p?: Json }; Returns: Json }
      admin_session: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_settings: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_staff: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_stock_movements: { Args: { p?: Json }; Returns: Json }
      admin_supplier: { Args: { p_id: string }; Returns: Json }
      admin_suppliers: { Args: Record<PropertyKey, never>; Returns: Json }
      allowed_next_statuses: { Args: { p_order_id: string }; Returns: Json }
      anonymize_customer: {
        Args: { p_customer_id: string }
        Returns: undefined
      }
      archive_product: {
        Args: { p_archived?: boolean; p_id: string }
        Returns: undefined
      }
      can_transition: {
        Args: { p_from: string; p_to: string }
        Returns: boolean
      }
      catalog_categories: { Args: Record<PropertyKey, never>; Returns: Json }
      catalog_home: { Args: Record<PropertyKey, never>; Returns: Json }
      catalog_product: { Args: { p_slug: string }; Returns: Json }
      catalog_products: { Args: { p?: Json }; Returns: Json }
      catalog_sitemap: { Args: Record<PropertyKey, never>; Returns: Json }
      change_order_status: {
        Args: { p_note?: string; p_order_id: string; p_status: string }
        Returns: string
      }
      complete_refund: {
        Args: { p_reference?: string; p_refund_id: string; p_status: string }
        Returns: undefined
      }
      count_stock: {
        Args: {
          p_batch_id?: string
          p_counted: number
          p_inventory_id: string
          p_reason?: string
        }
        Returns: number
      }
      delete_category: { Args: { p_id: string }; Returns: undefined }
      delete_delivery_zone: { Args: { p_id: string }; Returns: string }
      delete_product: { Args: { p_id: string }; Returns: string }
      expiry_alert_days: { Args: Record<PropertyKey, never>; Returns: number }
      has_role: {
        Args: { p_role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      inventory_report: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_open_at: { Args: { p_at: string }; Returns: boolean }
      is_open_now: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_team: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_warehouse: { Args: Record<PropertyKey, never>; Returns: boolean }
      local_today: { Args: Record<PropertyKey, never>; Returns: string }
      mark_cash_paid: { Args: { p_order_id: string }; Returns: undefined }
      money_round: { Args: { n: number }; Returns: number }
      my_order: { Args: { p_reference: string }; Returns: Json }
      my_order_history: { Args: { p_limit?: number }; Returns: Json }
      my_orders: { Args: Record<PropertyKey, never>; Returns: Json }
      my_roles: { Args: Record<PropertyKey, never>; Returns: string[] }
      new_reference: { Args: { p_prefix: string }; Returns: string }
      normalize_phone: { Args: { p: string }; Returns: string }
      place_order: {
        Args: { p_client_ip?: string; p_user_id?: string; payload: Json }
        Returns: Json
      }
      process_return: { Args: { payload: Json }; Returns: Json }
      purge_demo_data: { Args: Record<PropertyKey, never>; Returns: Json }
      purge_old_data: { Args: Record<PropertyKey, never>; Returns: Json }
      quote_order: { Args: { payload: Json }; Returns: Json }
      rate_limit_blocked: {
        Args: {
          p_bucket: string
          p_key: string
          p_max: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      rate_limit_hit: {
        Args: {
          p_bucket: string
          p_key: string
          p_max: number
          p_window_seconds: number
        }
        Returns: undefined
      }
      receive_purchase: { Args: { payload: Json }; Returns: Json }
      reorder_categories: { Args: { p_ids: string[] }; Returns: undefined }
      require_access: { Args: { p_ok: boolean }; Returns: undefined }
      reset_failed_payment: {
        Args: { p_phone: string; p_reference: string }
        Returns: boolean
      }
      save_category: { Args: { payload: Json }; Returns: string }
      save_delivery_zone: { Args: { payload: Json }; Returns: string }
      save_discount: { Args: { payload: Json }; Returns: string }
      save_order_type: { Args: { payload: Json }; Returns: undefined }
      save_product: { Args: { payload: Json }; Returns: string }
      save_purchase_order: { Args: { payload: Json }; Returns: string }
      save_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      save_supplier: { Args: { payload: Json }; Returns: string }
      set_batch_block: {
        Args: { p_batch_id: string; p_blocked: boolean; p_reason?: string }
        Returns: undefined
      }
      set_default_address: { Args: { p_id: string }; Returns: undefined }
      set_purchase_order_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      set_staff_roles: {
        Args: { p_roles: string[]; p_user_id: string }
        Returns: undefined
      }
      setting: { Args: { p_key: string }; Returns: Json }
      settle_payment: {
        Args: {
          p_amount: number
          p_payload?: Json
          p_reason?: string
          p_reference: string
          p_status: string
          p_transaction_ref: string
        }
        Returns: Json
      }
      store_config: { Args: Record<PropertyKey, never>; Returns: Json }
      store_timezone: { Args: Record<PropertyKey, never>; Returns: string }
      strip_sensitive: { Args: { j: Json }; Returns: Json }
      subscribe_newsletter: {
        Args: { p_client_ip?: string; p_email: string; p_locale?: string }
        Returns: undefined
      }
      track_order: {
        Args: { p_client_ip?: string; p_phone: string; p_reference: string }
        Returns: Json
      }
      try_uuid: { Args: { p: string }; Returns: string }
      unsubscribe_newsletter: { Args: { p_token: string }; Returns: boolean }
      update_inventory_settings: {
        Args: { p_id: string; payload: Json }
        Returns: undefined
      }
      write_off_expired: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "staff" | "warehouse"
      discount_type: "percent" | "fixed"
      payment_method: "cash" | "online"
      payment_status:
        | "pending"
        | "paid"
        | "failed"
        | "refunded"
        | "partially_refunded"
        | "voided"
      refund_status: "pending" | "completed" | "failed"
      return_condition: "resellable" | "damaged"
      stock_txn_type:
        | "opening"
        | "purchase_receipt"
        | "purchase_return"
        | "sale"
        | "sale_cancel"
        | "customer_return"
        | "adjustment"
        | "count_correction"
        | "waste_expired"
        | "waste_damaged"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "staff", "warehouse"],
      discount_type: ["percent", "fixed"],
      payment_method: ["cash", "online"],
      payment_status: [
        "pending",
        "paid",
        "failed",
        "refunded",
        "partially_refunded",
        "voided",
      ],
      refund_status: ["pending", "completed", "failed"],
      return_condition: ["resellable", "damaged"],
      stock_txn_type: [
        "opening",
        "purchase_receipt",
        "purchase_return",
        "sale",
        "sale_cancel",
        "customer_return",
        "adjustment",
        "count_correction",
        "waste_expired",
        "waste_damaged",
      ],
    },
  },
} as const
