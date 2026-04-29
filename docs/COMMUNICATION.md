# Communication Flows

## CEO → CTO

CEO delegates when a request has technical scope (architecture, repos, infra, CI/CD).

```
@ceo: "Set up the new project repo structure"
  → CEO detects technical scope
  → task(subagent_type="cto", prompt="Initialize repo stg-api with GitFlow...")
```

## CTO → fe / be

CTO delegates implementation to specialized engineers. Can run in parallel.

```
@cto: "Implement login feature"
  → task(subagent_type="fe", prompt="Implement login screen in ui/login/screen/")
  → task(subagent_type="be", prompt="Implement login routes in ui/login/web/")
```

For multi-turn work, use `task_id` to continue the same session:

```
task(subagent_type="fe", task_id="{id}", prompt="Adjust spacing after review")
```

## Hierarchy

```
CEO (@ceo)
 └── CTO (@cto)
      ├── fe (@fe)
      └── be (@be)
```
