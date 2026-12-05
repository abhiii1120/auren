# Auren — AI-Powered Full-Stack Web App Builder & Cloud IDE

Auren is a Lovable-inspired, microservices-based AI app builder and browser IDE. Users describe a web application in natural language, and **Blaze** (an autonomous LangChain + Gemini coding agent) inspects, creates, and updates a live **Next.js** workspace running inside an isolated, dynamically provisioned **Kubernetes pod** — complete with an in-browser Monaco code editor, interactive file tree, live preview iframe, S3 workspace persistence, and automatic idle pod cleanup.

The platform is engineered with a decoupled microservices backend deployed on **AWS EKS (`ap-southeast-2`)** and a **React + Vite** frontend served globally via **AWS S3 + CloudFront**.

---

## Table of Contents

- [Key Capabilities](#key-capabilities)
- [Engineering Approach & Design Decisions](#engineering-approach--design-decisions)
- [System Architecture](#system-architecture)
- [Microservices & Repository Structure](#microservices--repository-structure)
- [Tech Stack](#tech-stack)
- [API & Routing Reference](#api--routing-reference)
- [Local Development Setup](#local-development-setup)
- [AWS EKS & CloudFront Deployment Guide](#aws-eks--cloudfront-deployment-guide)
- [Autoscaling, Updates & Cleanup](#autoscaling-updates--cleanup)
- [Production Troubleshooting Notes](#production-troubleshooting-notes)

---

## Key Capabilities

- **AI Coding Agent ("Blaze") with Live Tool Execution**: Streams token-by-token responses over Server-Sent Events (SSE) while executing file-tree inspection and multi-file CRUD tools directly against the project's live runtime pod.
- **Per-Project Isolated Kubernetes Sandbox Pods**: Every project launches into its own Kubernetes Pod containing a Next.js dev server, an Express file-server sidecar, and a real-time S3 sync sidecar sharing an `emptyDir` volume.
- **Persistent Workspaces Across Ephemeral Pods**: On pod startup, `sync-service` restores the project from AWS S3 (or seeds S3 from the Next.js boilerplate on first launch) and continuously debounces local edits back to S3.
- **Redis-Powered Idle Pod Reaper**: Tracks preview and file-server activity in Redis using keyspace expiration events (`__keyevent@<db>__:expired`). Idle sandbox pods are automatically torn down after inactivity (default: 10 minutes) and seamlessly relaunched on the next visit.
- **Full Browser IDE & Workspace Management**: Built with `@monaco-editor/react` (custom `auren-dark` theme), `react-arborist` file explorer (create, rename, relocate, delete files/folders), split/toggleable code & live preview panes, inline project & conversation rename/delete controls, and route/component code splitting.
- **Production-Grade Auth & Access Control**: In-memory JWT access tokens (mitigating XSS storage risks) paired with HTTP-only refresh token cookies, deduplicated 401 refresh queuing, JWT + ownership verification on the `*.file-system.*` proxy, and automatic LLM model fallback (`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite`).

---

## Engineering Approach & Design Decisions

### 1. Multi-Container Sandbox Pods (`project-service` + Kubernetes API)
Instead of executing user-editable Next.js apps inside shared application servers, `project-service` uses `@kubernetes/client-node` (authorized via the `resource-manager` `ServiceAccount` and `ClusterRole` in `k8s/rbac.yml`) to dynamically create a Pod (`nextjs-pod-<projectId>`) and ClusterIP Service (`nextjs-service-<projectId>`) per active project:

- **`init-container` (`nextjs-boilerplate`)**: Copies the starter Next.js template from `/app` into the shared `emptyDir` volume (`/app-copy` → `/app`).
- **`nextjs-container` (`nextjs-boilerplate`, port `3000`)**: Runs `npm run dev` on the shared `/app` volume so any file edit triggers instant Next.js hot module replacement.
- **`file-server-container` (`express-file-server`, port `8080`)**: Exposes REST endpoints (`/file-tree`, `/files`) with strict path-traversal protection (`toAbsolutePath`) for both the browser IDE and the AI agent.
- **`sync-container` (`sync-service`)**: Watches `/app` with `chokidar` and syncs files to/from `s3://<S3_BUCKET>/projects/<PROJECT_ID>/`.

```
+-------------------------------------------------------------------------+
| Pod: nextjs-pod-<projectId>                                             |
|                                                                         |
|  [Init: init-container] ──(seeds boilerplate)──> [Volume: /app]         |
|                                                        ^                |
|        +-----------------------+-----------------------+                |
|        |                       |                       |                |
|        v                       v                       v                |
|  nextjs-container     file-server-container      sync-container         |
|  (Next.js :3000)      (Express API :8080)        (chokidar -> AWS S3)   |
+-------------------------------------------------------------------------+
         ^                       ^
         | :80 -> :3000          | :8000 -> :8080
+-------------------------------------------------------------------------+
| ClusterIP Service: nextjs-service-<projectId>                           |
+-------------------------------------------------------------------------+
```

### 2. Dynamic Subdomain & Runtime Proxying (With File-System Auth)
`project-service` acts as both the project lifecycle controller and the dynamic L7 reverse proxy for sandbox pods:
- **Preview & File-System Host Routing**: Requests matching `*.preview.*` or `*.file-system.*` are intercepted before API routes, mapped by subdomain (`<runtimeId>`), and forwarded via cached `http-proxy-middleware` instances to `http://nextjs-service-<runtimeId>` (port `80` for Next.js preview, port `8000` for `express-file-server`) with `502` error handling when a pod is still starting.
- **JWT + Ownership Authorization on `*.file-system.*`**: Before proxying any file-tree or file CRUD request, `authorizeFileSystemRequest` verifies the `Authorization: Bearer <token>` JWT against `ACCESS_TOKEN_SECRET` and confirms in MongoDB that the authenticated user owns the target project (`401`/`403`/`404`).
- **Vite Dev Proxy Support**: During local frontend development, `frontend/vite.config.js` rewrites `/runtime/<runtimeId>/*` requests and injects `Host: <runtimeId>.file-system.localhost` while preserving auth headers so the IDE can talk to sandbox file servers securely without CORS issues.

### 3. Cost-Efficient Ephemeral Compute via Redis Idle Reaper
Running Next.js dev pods (`1024Mi`–`2048Mi` memory limit each) indefinitely for inactive projects wastes cluster capacity.
- Every proxied preview or file-server request calls `recordActivity(uniqueId)`, refreshing `preview:active:<uniqueId>` in Redis with a `PX` TTL (`PREVIEW_IDLE_TTL_MS`, defaulting to `600000` ms / 10 minutes).
- Redis emits a keyspace expiration notification (`notify-keyspace-events` with `Ex`).
- `project-service` listens on `__keyevent@<db>__:expired`, acquires a short-lived distributed lock (`SET preview:reaping:<uniqueId> 1 EX 60 NX`) so only one replica acts, deletes the Kubernetes Pod and Service, resets the project status to `created` in MongoDB, and broadcasts on `preview:reaped` so all replicas evict cached proxies.
- Because `sync-service` continuously syncs files to S3, reopening the project simply relaunches the pod and restores the exact codebase.

### 4. Event-Driven Decoupling with RabbitMQ
- **Project Creation (`project_created`)**: When a user creates a project via `POST /api/projects`, `project-service` persists it to MongoDB and publishes `{ projectId, userId }` to the durable `project_created` queue (`amqplib`). `ai-service` consumes that queue asynchronously (`setupConsumers`) to initialize its own project metadata record.
- **Cascading Project Deletion (`project_deleted`)**: When a user deletes a project via `DELETE /api/projects/:projectId`, `project-service` removes the project, deletes its Kubernetes Pod and ClusterIP Service, clears Redis tracking/proxy caches (`stopTracking`), and publishes `project_deleted`. `ai-service` consumes it to delete its matching project record, conversations, and messages—keeping service databases independent and consistent.

### 5. Reliable AI Agent Tool-Calling & SSE Streaming (`ai-service`)
LLM tool-calling over complex React/Next.js files can fail due to malformed payloads or strict provider message rules. `ai-service` addresses this with:
- **Payload Normalization & Code Sanitization (`fs.tool.ts`)**: `normalizeFilesPayload` accepts arrays, single objects, or path-to-content maps from the LLM, and `sanitizeCodeContent` repairs accidental LLM double-escaped quotes (`\"`) and literal `\n` sequences outside string/template/regex literals.
- **Gemini History Sanitization (`ai.controller.ts`)**: Before invoking LangGraph, the last 30 DB messages are normalized to guarantee the sequence starts with a `HumanMessage` and every `AIMessage` with `tool_calls` is immediately followed by its matching `ToolMessage` responses.
- **Model Fallback & Structured Outputs**: `mainAgent` uses `modelFallbackMiddleware` (`gemini-3.8-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite`), while `getConversationTitle` uses Zod-validated structured outputs to auto-name new chats.
- **LangSmith Observability**: Configured via environment variables in `k8s/ai-deployment.yml` to trace agent steps, latency, and tool calls.

### 6. Code-Split React + Vite Frontend & Dual-Origin Cloud Deployment
- **Route, Pane & Vendor Code Splitting (`frontend/`)**:
  - Routes (`Login`, `Register`, `ProjectsPage`, `WorkspacePage`), heavy IDE panes (`FileExplorer` with `react-arborist`, `CodeEditorPane` with `@monaco-editor/react`, `PreviewPane`, `ChatPanel` with `react-markdown`), and the `AeroShards` WebGPU shader (`vgpu`) are lazy-loaded via `React.lazy` + `Suspense`.
  - `frontend/vite.config.js` splits stable dependencies (`react-vendor`, `state-network`, `motion-vendor`) via `build.rolldownOptions.output.codeSplitting`, keeping the initial entry chunk at `~51 kB` (`~18 kB` gzip) with zero bundle-size warnings.
- **Dual-Origin Single-Domain Cloud Deployment (AWS EKS + S3 + CloudFront)**:
  - The static Vite build (`frontend/dist`) is hosted on **AWS S3** behind **CloudFront** (with custom `403`/`404` → `/index.html` responses for React Router).
  - CloudFront routes `/api/*` requests to the **EKS nginx Ingress Load Balancer** origin (`CachingDisabled`, `AllViewer` origin request policy, all HTTP methods enabled), keeping frontend and API under a single origin so HTTP-only refresh cookies work seamlessly.

---

## System Architecture

```mermaid
flowchart TB
    Browser["Browser (React + Vite SPA)"]

    subgraph Edge["AWS Edge & CDN"]
        CF["Amazon CloudFront\n(HTTPS + Path Routing)"]
        S3Front["AWS S3 Bucket\n(Static Frontend Build)"]
    end

    subgraph EKS["AWS EKS Cluster (ap-southeast-2)"]
        ELB["AWS Load Balancer"]
        Ingress["nginx Ingress Controller\n(k8s/ingress.yml)"]

        Auth["auth-service\n(:4000 · 2 replicas)"]
        Project["project-service\n(:3000 · RBAC Pod Manager & Proxy)"]
        AI["ai-service\n(:3001 · LangChain Blaze Agent)"]

        subgraph Sandbox["Dynamic Project Sandbox Pod (per active project)"]
            Init["init-container\n(nextjs-boilerplate)"]
            Next["nextjs-container\n(:3000)"]
            FS["express-file-server\n(:8080)"]
            Sync["sync-container\n(chokidar watcher)"]
        end
    end

    subgraph Managed["External Managed Services"]
        Mongo["MongoDB Atlas\n(AUTH_DB, PROJECT_DB, AI_DB)"]
        Redis["Managed Redis / Redis Cloud\n(Idle TTL & Keyspace Events)"]
        Rabbit["CloudAMQP / RabbitMQ\n(project_created & project_deleted)"]
        S3Sync["AWS S3 (loveable-sync-bucket)\n(projects/<projectId>/)"]
        Gemini["Google Gemini API\n+ LangSmith Tracing"]
    end

    Browser --> CF
    CF -- "Default (/*)" --> S3Front
    CF -- "/api/*" --> ELB
    Browser -. "*.preview.* / *.file-system.*" .-> ELB

    ELB --> Ingress
    Ingress -- "/api/auth" --> Auth
    Ingress -- "/api/projects" --> Project
    Ingress -- "/api/ai" --> AI
    Ingress -- "*.preview.* / *.file-system.*" --> Project

    Auth --> Mongo
    Project --> Mongo
    Project --> Redis
    Project --> Rabbit
    Project -- "Creates/Deletes Pods & Services" --> Sandbox
    Project -- "HTTP Proxy (:80 / :8000)" --> Sandbox

    AI --> Mongo
    AI --> Rabbit
    AI --> Gemini
    AI -- "Tool Calls (:8000)" --> FS

    Init -. "Seeds /app" .-> Next
    Sync <--> S3Sync
```

---

## Microservices & Repository Structure

```text
loveable/
├── frontend/                  # React 19 + Vite SPA (IDE, Monaco, Arborist, Chat, Auth)
├── auth-service/              # Express + TypeScript JWT & refresh-cookie authentication service
├── project-service/           # Project CRUD, K8s sandbox lifecycle, dynamic proxy, Redis idle reaper
├── ai-service/                # LangChain + Gemini ("Blaze") SSE streaming agent & chat persistence
├── express-file-server/       # Pod sidecar exposing /file-tree and /files CRUD on /app
├── sync-service/              # Pod sidecar bootstrapping from & debounced-syncing to AWS S3
├── nextjs-boilerplate/        # Next.js 16 + Tailwind v4 starter image used inside sandbox pods
├── k8s/                       # Kubernetes Deployments, ClusterIP Services, Ingress, RBAC, Secrets
└── skaffold.yml               # Local Skaffold v4beta13 dev config (Docker Desktop K8s + file sync)
```

| Service / Component | Port (Container → K8s Service) | Replicas (K8s) | Health Endpoints | Core Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| **`frontend`** | `5173` (dev) / S3+CF (prod) | Static | — | Code-split Auth UI, project management (create/rename/delete), Monaco editor, `react-arborist` file tree, live preview pane, SSE AI chat with conversation rename/delete |
| **`auth-service`** | `4000` → `80` | `1` (local) / `2` (prod) | `/_status/healthz` | User registration/login (`bcryptjs`), 15m JWT access token + 7d HTTP-only refresh cookie, `/me` profile |
| **`project-service`** | `3000` → `80` | `1` | `/_status/healthz`, `/_status/readyz` | Project CRUD (with K8s Pod/Service cleanup on delete), K8s sandbox provisioning, JWT-authenticated `*.file-system.*` & `*.preview.*` proxy, Redis idle reaper, RabbitMQ publisher |
| **`ai-service`** | `3001` → `80` | `1` | `/_status/healthz`, `/_status/readyz` | RabbitMQ consumers (`project_created`, `project_deleted`), conversation/message CRUD, SSE streaming LangGraph agent + 5 file tools |
| **`express-file-server`** | `8080` → `8000` (per-pod) | Per-project sidecar | `/health` | Reads file trees and reads/creates/updates/deletes files inside `/app` with path-escape validation |
| **`sync-service`** | — (worker) | Per-project sidecar | — | Restores project files from S3 on boot (or uploads boilerplate) and debounces `chokidar` changes to S3 |
| **`nextjs-boilerplate`** | `3000` → `80` (per-pod) | Per-project init + app | — | Base Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 app template edited by the user/AI |

---

## Tech Stack

### Frontend (`frontend/`)
- **Core**: React 19, Vite 8, React Router 8, Redux Toolkit
- **Styling & UI**: Tailwind CSS v4, `@base-ui/react`, `shadcn`, `lucide-react`, `motion`
- **IDE & Chat**: `@monaco-editor/react`, `react-arborist`, `react-markdown`, `remark-gfm`, `axios`

### Backend & AI Microservices
- **Runtime & Framework**: Node.js 22 (`node:22-alpine`), TypeScript, Express 5, `tsx`
- **AI & Observability**: `langchain`, `@langchain/core`, `@langchain/langgraph`, `@langchain/google`, `zod`, LangSmith tracing
- **Data & Messaging**: MongoDB (`mongoose` 9), Managed Redis (`ioredis`), RabbitMQ (`amqplib`)
- **Security & Proxy**: `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `http-proxy-middleware`, `pino`
- **Kubernetes & Storage**: `@kubernetes/client-node`, `@aws-sdk/client-s3`, `chokidar`

### Infrastructure & Managed Cloud Services
- **Containerization & Orchestration**: Docker (`linux/amd64`), Kubernetes, Skaffold (`skaffold/v4beta13`), `ingress-nginx`
- **AWS Cloud**: Amazon EKS (`ap-southeast-2`), Amazon ECR, Amazon S3 (`loveable-sync-bucket` + frontend static hosting), Amazon CloudFront, AWS Certificate Manager (ACM)
- **External Managed Services**: MongoDB Atlas, Redis Cloud (with keyspace notifications `Ex`), CloudAMQP (RabbitMQ), Google Gemini API, LangSmith

---

## API & Routing Reference

### Ingress Rules (`k8s/ingress.yml`)
The nginx Ingress (`pineapple`) routes traffic inside the cluster:
- `/api/auth` → `auth-service:80`
- `/api/projects` → `project-service:80`
- `/api/ai` → `ai-service:80`
- Host `*.preview.localhost` (`/` path) → `project-service:80` (proxied to sandbox Next.js `:3000`)
- Host `*.file-system.localhost` (`/` path) → `project-service:80` (proxied to sandbox file-server `:8080`)

### Service Endpoints

<details>
<summary><strong>auth-service</strong> — <code>/api/auth</code></summary>

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register user, issue access token & HTTP-only refresh cookie |
| `POST` | `/api/auth/login` | Public | Authenticate user, issue access token & HTTP-only refresh cookie |
| `POST` | `/api/auth/refresh-token` | Cookie | Rotate/issue fresh short-lived access token |
| `POST` | `/api/auth/logout` | Public | Clear refresh cookie |
| `GET` | `/api/auth/me` | Bearer JWT | Return authenticated user profile |
| `GET` | `/_status/healthz` | Public | Liveness/readiness health check |

</details>

<details>
<summary><strong>project-service</strong> — <code>/api/projects</code></summary>

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/projects` | Bearer JWT | List projects belonging to the authenticated user |
| `POST` | `/api/projects` | Bearer JWT | Create project in MongoDB and publish `project_created` to RabbitMQ |
| `PATCH` | `/api/projects/:projectId` | Bearer JWT | Rename an owned project |
| `DELETE` | `/api/projects/:projectId` | Bearer JWT | Delete an owned project, tear down its K8s Pod/Service, and publish `project_deleted` |
| `POST` | `/api/projects/:projectId/launch` | Bearer JWT | Provision/verify Kubernetes Pod & Service and refresh Redis activity TTL |
| `GET` | `/_status/healthz`, `/_status/readyz` | Public | Liveness and readiness probes |

</details>

<details>
<summary><strong>ai-service</strong> — <code>/api/ai</code></summary>

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/ai/projects/:projectId/conversations` | Bearer JWT | List non-empty conversations for a project |
| `POST` | `/api/ai/projects/:projectId/conversations` | Bearer JWT | Create a new conversation |
| `GET` | `/api/ai/conversations/:conversationId/messages` | Bearer JWT | Fetch sanitized user & final AI messages |
| `PATCH` | `/api/ai/conversations/:conversationId` | Bearer JWT | Rename an owned conversation |
| `DELETE` | `/api/ai/conversations/:conversationId` | Bearer JWT | Delete an owned conversation and all its messages |
| `POST` | `/api/ai/message` | Bearer JWT | Run Blaze agent & stream SSE events (`token`, `done`, `error`) with `X-Conversation-Id` / `X-Conversation-Title` headers |
| `GET` | `/_status/healthz`, `/_status/readyz` | Public | Liveness and readiness probes |

</details>

<details>
<summary><strong>express-file-server</strong> — Sandbox Sidecar (Port <code>8080</code> / Service <code>8000</code>, protected via <code>project-service</code> JWT &amp; ownership proxy)</summary>

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/file-tree` | Returns newline-separated list of project file paths in `/app` |
| `GET` | `/files?filenames=a,b` | Reads UTF-8 file contents for requested paths |
| `POST` | `/files` | Creates files (including parent directories) |
| `PATCH` | `/files` | Updates/overwrites existing files |
| `DELETE` | `/files?filenames=a,b` | Deletes files or directories |
| `GET` | `/health` | Sidecar health check |

</details>

---

## Local Development Setup

### Prerequisites
- **Node.js 22+** and **npm**
- **Docker Desktop** with **Kubernetes enabled** (`docker-desktop` context)
- **`kubectl`** and **`skaffold`**
- External or local instances for **MongoDB**, **Redis** (with `notify-keyspace-events` including `Ex`), **RabbitMQ**, an **AWS S3 bucket** (for `sync-service`), and a **Google Gemini API key**

### 1. Install `ingress-nginx` in Local Kubernetes
```bash
kubectl config use-context docker-desktop
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.10.0/deploy/static/provider/cloud/deploy.yaml
kubectl wait --namespace ingress-nginx --for=condition=ready pod --selector=app.kubernetes.io/component=controller --timeout=90s
```

### 2. Configure Kubernetes Secrets
Create `k8s/secrets.yml` using [`k8s/secrets.example.yml`](k8s/secrets.example.yml) as a template (applied automatically by `skaffold.yml` alongside `k8s/rbac.yml`):

```yaml
# Example k8s/secrets.yml (do not commit real credentials)
apiVersion: v1
kind: Secret
metadata:
  name: auth
stringData:
  ACCESS_TOKEN_SECRET: <your-access-secret>
  REFRESH_TOKEN_SECRET: <your-refresh-secret>
type: Opaque
---
apiVersion: v1
kind: Secret
metadata:
  name: database
stringData:
  AUTH_DB: <mongodb-uri-auth>
  PROJECT_DB: <mongodb-uri-project>
  AI_DB: <mongodb-uri-ai>
type: Opaque
---
apiVersion: v1
kind: Secret
metadata:
  name: redis
stringData:
  REDIS_URL: <redis-connection-url>
type: Opaque
---
apiVersion: v1
kind: Secret
metadata:
  name: aws
stringData:
  AWS_ACCESS_KEY_ID: <aws-access-key>
  AWS_SECRET_ACCESS_KEY: <aws-secret-key>
type: Opaque
---
apiVersion: v1
kind: Secret
metadata:
  name: message-broker
stringData:
  MESSAGE_BROKER_URL: <amqp-url>
type: Opaque
---
apiVersion: v1
kind: Secret
metadata:
  name: ai
stringData:
  GEMINI_API_KEY: <gemini-api-key>
  LANGSMITH_TRACING: "true"
  LANGSMITH_ENDPOINT: "https://api.smith.langchain.com"
  LANGSMITH_API_KEY: <langsmith-api-key>
  LANGSMITH_AGENT_ID: <langsmith-project-or-agent-id>
  LANGSMITH_AGENT_ENVIRONMENT: "development"
type: Opaque
```

### 3. Deploy Backend & Build Sandbox Images (One-Time / When Backend Changes)
[`skaffold.yml`](skaffold.yml) builds all 6 images locally (`push: false`, `imagePullPolicy: IfNotPresent`), tags `nextjs-boilerplate:latest`, `express-file-server:latest`, and `sync-service:latest` for dynamically spawned sandbox pods, and applies all [`k8s/`](k8s/ingress.yml) manifests (`rbac.yml`, `secrets.yml`, Deployments, Services, Ingress):

```bash
# Deploy once and keep pods running in Docker Desktop K8s (persists across restarts)
skaffold run

# Verify all backend pods are 1/1 Running
kubectl get pods
```

> **Tip (`skaffold run` vs `skaffold dev`)**: `skaffold dev` tears down all Kubernetes resources on `Ctrl+C`. Use `skaffold run` so your backend stays running in Docker Desktop Kubernetes, or use `skaffold dev --port-forward --cleanup=false` when actively editing backend code with `tsx watch` hot-sync so pods stay alive when you exit.

### 4. Start Local Traffic & Frontend (Daily Workflow)
Once deployed with `skaffold run`, you do **not** need to run Skaffold again to start the app—just port-forward `ingress-nginx` and run Vite:

1. **Terminal 1 — Port-forward `ingress-nginx` to port `80`**:
   ```bash
   kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller 80:80
   ```
   > **Why this is required on Windows Docker Desktop**: Kind-based Docker Desktop clusters assign `ingress-nginx` an internal Docker IP (`172.18.0.x`), and `127.0.0.1:80` can stall (`Error: socket hang up` in Vite) due to `wslrelay.exe` / `com.docker.backend.exe`. Running `kubectl port-forward ... 80:80` binds `[::1]:80`, allowing `http://localhost`, `*.preview.localhost`, and `*.file-system.localhost` to route cleanly into the cluster.

2. **Terminal 2 — Start the React frontend**:
   `frontend/vite.config.js` proxies `/api/*` to `http://localhost` and `/runtime/<runtimeId>/*` to `<runtimeId>.file-system.localhost`:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. **Open `http://localhost:5173`** in your browser.

#### Quick Local Sanity Check
```bash
# Should return HTTP 401 from Express (not timeout / socket hang up)
curl -i http://localhost/api/auth/me
```

---

## AWS EKS & CloudFront Deployment Guide

This project was deployed to **`ap-southeast-2` (Sydney)** with AWS EKS + S3 + CloudFront. (The repository's current manifests and `skaffold.yml` are configured for local Docker Desktop Kubernetes; to deploy to EKS, point image fields in `k8s/*-deployment.yml`, `project-service/src/service/kubernetes.service.ts`, and a production `skaffold-eks.yml` to your ECR URIs.)

### 1. Create IAM User & Configure AWS CLI
Create a dedicated CLI IAM user with policies covering EKS, EC2, VPC, CloudFormation, IAM, ECR, S3, CloudFront, and ACM, then authenticate locally:
```bash
aws configure
aws sts get-caller-identity
```

### 2. Provision the EKS Cluster (`ap-southeast-2`)
```bash
eksctl create cluster \
  --name auren-cluster \
  --region ap-southeast-2 \
  --nodegroup-name auren-nodes \
  --node-type t3.medium \
  --nodes 2 \
  --nodes-min 1 \
  --nodes-max 4 \
  --managed

kubectl get nodes
```
> **Note**: Each sandbox pod requests `1792Mi` RAM (`1024Mi` Next.js + `512Mi` file server + `256Mi` sync) and `850m` CPU, so size node types/counts accordingly for concurrent active projects.

### 3. Create ECR Repositories & S3 Sync Bucket
Create all 6 container repositories declared in `skaffold-eks.yml`:
```bash
for svc in ai-service auth-service project-service express-file-server nextjs-boilerplate sync-service; do
  aws ecr create-repository --repository-name $svc --region ap-southeast-2
done

# Authenticate Docker with ECR (valid for 12 hours)
aws ecr get-login-password --region ap-southeast-2 | \
  docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.ap-southeast-2.amazonaws.com
```
Ensure your S3 workspace persistence bucket exists (defaults to `loveable-sync-bucket` in `sync-service/src/config/env.ts` in `ap-southeast-2`).

### 4. Apply RBAC, Secrets & Deploy Microservices via Skaffold
```bash
# Apply ServiceAccount, ClusterRole, ClusterRoleBinding for project-service
kubectl apply -f k8s/rbac.yml

# Build (linux/amd64), push sha256-tagged images to ECR, and apply k8s/ manifests
skaffold run -f skaffold-eks.yml
```
> Note: Ensure `skaffold-eks.yml`, `k8s/*-deployment.yml`, and `project-service/src/service/kubernetes.service.ts` use your AWS `<ACCOUNT_ID>` and `ap-southeast-2` ECR URIs.

### 5. Install `ingress-nginx` on EKS & Verify Backend
```bash
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.12.1/deploy/static/provider/cloud/deploy.yaml

# Retrieve the public AWS Load Balancer hostname
kubectl get service -n ingress-nginx

# Verify pods and health
kubectl get pods
kubectl get ingress
```

### 6. Deploy React Frontend to S3 + CloudFront
1. **Request ACM SSL Certificate (must be in `us-east-1` for CloudFront)**:
   ```bash
   aws acm request-certificate \
     --domain-name <your-domain> \
     --subject-alternative-names "*.<your-domain>" \
     --validation-method DNS \
     --region us-east-1
   ```
   Add the DNS validation CNAME and wait until `Certificate.Status` is `ISSUED`.
2. **Build & Upload Frontend**:
   ```bash
   cd frontend
   npm install
   npm run build

   aws s3 mb s3://<your-frontend-bucket> --region ap-southeast-2
   aws s3 website s3://<your-frontend-bucket> --index-document index.html --error-document index.html
   aws s3 sync dist/ s3://<your-frontend-bucket> --delete
   ```
3. **Configure CloudFront Distribution**:
   - **Origin 1 (Default)**: S3 website endpoint serving static assets (`CachingOptimized`, `redirect-to-https`).
   - **Custom Error Responses**: Map `403` and `404` → `/index.html` with HTTP `200` so React Router deep links (`/projects/:projectId`) work on reload.
   - **Origin 2 (EKS Backend)**: Point to the `ingress-nginx-controller` Load Balancer hostname (`HTTP only`, Port `80`).
   - **Behavior for `/api/*`**: Route to Origin 2 with Allowed HTTP Methods `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`, Cache Policy `CachingDisabled`, and Origin Request Policy `AllViewer` (required so auth cookies and `Authorization` headers reach backend pods).
4. **DNS Records**:
   - Point your primary domain (`www` / apex) CNAME/Alias to `<distribution>.cloudfront.net`.
   - Point wildcard subdomains (`*.preview.<your-domain>`, `*.file-system.<your-domain>`) to the EKS Load Balancer hostname (and update `k8s/ingress.yml` + `project-service/src/service/project.service.ts` `previewUrl` to match your production domain).

---

## Autoscaling, Updates & Cleanup

### Pod & Node Autoscaling
```bash
# 1. Install Metrics Server (required for HPA)
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml

# 2. Configure Horizontal Pod Autoscaler (example: auth-deployment)
kubectl autoscale deployment auth-deployment --min=2 --max=5 --cpu-percent=50

# 3. Associate OIDC & deploy Cluster Autoscaler for node scaling
eksctl utils associate-iam-oidc-provider --cluster auren-cluster --region ap-southeast-2 --approve
eksctl create iamserviceaccount \
  --cluster auren-cluster \
  --namespace kube-system \
  --name cluster-autoscaler \
  --attach-policy-arn arn:aws:iam::aws:policy/AutoScalingFullAccess \
  --approve
```

### Rolling Updates
- **Backend Microservices**: Re-run `skaffold run -f skaffold-eks.yml`. Skaffold rebuilds changed contexts, pushes new `sha256` digests, and performs a rolling update.
- **Frontend**:
  ```bash
  cd frontend && npm run build
  aws s3 sync dist/ s3://<your-frontend-bucket> --delete
  aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> --paths "/*"
  ```

### Teardown / Cleanup
```bash
skaffold delete -f skaffold-eks.yml
eksctl delete cluster --name auren-cluster --region ap-southeast-2
```

---

## Production Troubleshooting Notes

Real issues addressed during AWS EKS + CloudFront deployment:

1. **ACM Certificate Region Mismatch (`ERR_CERT_AUTHORITY_INVALID`)**: CloudFront strictly requires ACM certificates in `us-east-1`, whereas an EKS Load Balancer in `ap-southeast-2` requires an ACM certificate in `ap-southeast-2` for direct wildcard subdomain TLS (`*.preview.<domain>`).
2. **ELB HTTPS → Nginx `400 Bad Request`**: When terminating TLS at the AWS Load Balancer via `service.beta.kubernetes.io/aws-load-balancer-ssl-cert` annotations, patch `ingress-nginx-controller` port `443`'s `targetPort` from `https` to `http` because the ELB forwards plain HTTP to nginx after terminating TLS.
3. **Wildcard Subdomains Returning 404 in Production**: Always set explicit `host:` fields on `k8s/ingress.yml` rules for both your root domain and wildcard preview/file-system subdomains. (Currently `k8s/ingress.yml` uses `*.preview.localhost` and `*.file-system.localhost` for local testing—update these to your production domain before live wildcard routing.)
4. **CloudFront `/api/*` Returning 405 or S3 HTML**: Ensure the `/api/*` CloudFront behavior allows all HTTP methods (`POST`, `PATCH`, `DELETE`, etc.), uses `CachingDisabled`, and attaches `AllViewer` so auth cookies and bodies are forwarded.
5. **Metrics Server `MissingEndpoints`**: On EKS, patch `metrics-server` in `kube-system` to include `--kubelet-insecure-tls` and ensure the Service selector matches `{"k8s-app": "metrics-server"}`.
6. **Cluster Autoscaler Not Scaling**: Verify `--node-group-auto-discovery=asg:tag=k8s.io/cluster-autoscaler/enabled,k8s.io/cluster-autoscaler/<ACTUAL-CLUSTER-NAME>` matches your real EKS cluster name.
7. **Local vs Production Notes**:
   - The repo is currently configured for local Docker Desktop Kubernetes (`skaffold.yml`, `imagePullPolicy: IfNotPresent`, local image names, `*.preview.localhost`).
   - When deploying to EKS, switch image names to ECR URIs, set `imagePullPolicy: Always` (or sha256 digest tags), and update `k8s/ingress.yml` + `project-service/src/service/project.service.ts` preview URLs to your production domain.
