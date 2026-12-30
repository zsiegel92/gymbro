.PHONY: dev build lint format type-check test db-push db-seed seed-fixtures check-fixtures verify-user mcp-docs

dev build lint format type-check test mcp-docs:
	pnpm run $@

# Add REMOTE=TRUE to select REMOTE_DATABASE_URL from .env.
db-push:
	REMOTE=$(if $(REMOTE),$(REMOTE),false) pnpm run db:push

db-seed:
	REMOTE=$(if $(REMOTE),$(REMOTE),false) pnpm run db:seed

seed-fixtures:
	REMOTE=$(if $(REMOTE),$(REMOTE),false) pnpm run db:seed-fixtures

check-fixtures:
	REMOTE=$(if $(REMOTE),$(REMOTE),false) pnpm run db:check-fixtures

ifeq ($(firstword $(MAKECMDGOALS)),verify-user)
verify_args := $(wordlist 2,$(words $(MAKECMDGOALS)),$(MAKECMDGOALS))
ifneq ($(word 2,$(verify_args)),)
$(error Supply one email address)
endif
ifneq ($(verify_args),)
ifdef EMAIL
$(error Supply one email address)
endif
ifneq ($(findstring @,$(verify_args)),)
.PHONY: $(verify_args)
$(verify_args): verify-user
	@:
endif
endif
endif

export VERIFY_USER_EMAIL := $(or $(value EMAIL),$(verify_args))

verify-user:
	REMOTE=$(if $(REMOTE),$(REMOTE),false) pnpm run db:verify-user -- "$${VERIFY_USER_EMAIL}"
