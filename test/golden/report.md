# Architecture report

- Modules: 5, files: 15, endpoints: 5, tables/collections: 9
- Drift: FAIL (1 unaccepted, 0 accepted, threshold 0)

## Drift

- added table typeorm:users: table added

## Dependency cycles

- OrdersModule, UsersModule
- orders, users

## Most depended-on modules

- shared (3)
- orders (2)
- users (2)

## Mutating endpoints with no guard found

- DELETE /api/orders/:id (src/orders/orders.controller.ts:20)

## ORM and SQL mismatches

- prisma Line: no matching table in the SQL files
- prisma Tag: no matching table in the SQL files
- prisma invoices: no matching table in the SQL files

## Omitted from diagrams

- The composition root (files directly in the source root) is left out of the architecture view

## Diagrams

### Architecture

```mermaid
%% archplumb model=98a420894ad3 - do not edit
flowchart LR
  client(["API clients"])
  subgraph tier_entry["Entry points"]
    mod_billing["billing"]
    mod_orders["orders"]
  end
  subgraph tier_application["Application"]
    mod_users["users"]
  end
  subgraph tier_foundation["Foundation"]
    mod_shared["shared"]
  end
  subgraph tier_data["Data stores"]
    store_document[("Document database")]
    store_relational[("Relational database")]
  end
  subgraph tier_external["External and async"]
    async_Queue_emails_0355bb[["Queue emails"]]
    ext_http["External HTTP services"]
  end
  client -->|"2 endpoints"| mod_billing
  client -->|"3 endpoints"| mod_orders
  mod_orders --> async_Queue_emails_0355bb
  mod_orders --> ext_http
  mod_orders --> mod_shared
  mod_orders --> mod_users
  mod_orders --> store_relational
  mod_users --> mod_orders
  mod_users --> mod_shared
  mod_users --> store_document
  classDef boxNode fill:#ffffff,stroke:#1c2b33,color:#1c2b33
  class mod_billing,mod_orders,mod_shared,mod_users boxNode
  classDef actorNode fill:#1c2b33,stroke:#1c2b33,color:#ffffff
  class client actorNode
  classDef storeNode fill:#eef4f2,stroke:#0f766e,color:#1c2b33
  class store_document,store_relational storeNode
  classDef queueNode fill:#ffffff,stroke:#0f766e,color:#1c2b33
  class async_Queue_emails_0355bb queueNode
  classDef externalNode fill:#f8faf9,stroke:#1c2b33,color:#1c2b33,stroke-dasharray:4 3
  class ext_http externalNode
```

### Collections (mongoose)

```mermaid
%% archplumb model=98a420894ad3 - do not edit
classDiagram
  class Address
  Address : ObjectId id
  Address : String city
  Address : String zip
  class Profile
  Profile : ObjectId id
  Profile : string userId
  Profile : ObjectId avatar
  Profile : AddressSchema_array addresses
  class Avatar
  Profile *-- Address : addresses
  Profile ..> Avatar : avatar
```

### Tables (prisma)

```mermaid
%% archplumb model=98a420894ad3 - do not edit
erDiagram
  Line {
    Int id PK
    Int invoice_id FK "indexed"
    String note
  }
  Tag {
    Int id PK
  }
  invoices {
    Int id PK
    String number UK
  }
  Line }o--|| invoices : "invoice_id, on delete Cascade"
  invoices }o--o{ Tag : "many-to-many"
```

### Tables (sql)

```mermaid
%% archplumb model=98a420894ad3 - do not edit
erDiagram
  orders {
    uuid id PK
    text status "indexed"
    uuid user_id FK
    timestamp created_at
    numeric_10_2 total
  }
  users {
    uuid id PK
    varchar_255 email UK
    timestamp created_at
  }
  orders }o--|| users : "user_id, on delete CASCADE"
```

### Tables (typeorm)

```mermaid
%% archplumb model=98a420894ad3 - do not edit
erDiagram
  orders {
    uuid id PK
    timestamp created_at
    string status "indexed"
    decimal total
    uuid user_id FK
  }
  users {
    uuid id PK
    timestamp created_at
    string email UK
  }
  orders }o--|| users : "user_id, on delete CASCADE"
  users }o--o{ users : "many-to-many"
```

### NestJS modules

```mermaid
%% archplumb model=98a420894ad3 - do not edit
flowchart LR
  AppModule["AppModule"]
  OrdersModule["OrdersModule"]
  UsersModule["UsersModule"]
  AppModule --> OrdersModule
  AppModule --> UsersModule
  OrdersModule --> UsersModule
  UsersModule --> OrdersModule
```
