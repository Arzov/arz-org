# Required Local Tools

These CLI tools must be installed and authenticated before the agent system can operate. Verify each one before starting any task that depends on it.

---

## `gh` — GitHub CLI

Used for: repo creation, branch management, PRs, releases, repo settings.

```bash
# Verify
gh --version

# Install (if missing)
brew install gh

# Authenticate
gh auth login
```

---

## Google Drive — Manual

Used for: creating Shared Drives and department folders per project.

All Google Drive operations are performed manually via [drive.google.com](https://drive.google.com). No CLI or MCP integration is in use.

**Per-project setup (done once at project creation):**
1. Go to drive.google.com → Shared Drives → New
2. Create `{project-name}-loc`, `{project-name}-dev`, `{project-name}-prd`
3. Inside each drive, create 6 folders: `design/`, `finance/`, `growth/`, `legal/`, `strategy/`, `tech/`
4. Copy each drive URL and update `{project-name}/README.md`

---

## `gcloud` — Google Cloud SDK

Used for: GCP project management, Cloud Storage (Terraform state buckets), IAM, deployment targets.

```bash
# Verify
gcloud --version

# Install (if missing)
brew install --cask google-cloud-sdk

# Authenticate
gcloud auth login
gcloud config set project {gcp-project-id}
```

---

## `terraform` — Infrastructure as Code

Used for: provisioning all cloud infrastructure (GCP resources, environments, networking). No manual changes in the cloud console.

```bash
# Verify
terraform --version

# Install (if missing)
brew install terraform
```

> Terraform state is stored in GCP buckets — one per project/environment. Never run `terraform apply` without a reviewed plan.

---

## Status Check (run all at once)

```bash
gh --version && echo "gh ✓" || echo "gh ✗"
gcloud --version && echo "gcloud ✓" || echo "gcloud ✗"
terraform --version && echo "terraform ✓" || echo "terraform ✗"
```
