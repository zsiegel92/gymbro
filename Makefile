.PHONY: dev build lint format type-check test db-push db-seed verify-user mcp-docs

dev build lint format type-check test mcp-docs:
	pnpm run $@

db-push:
	pnpm run db:push

db-seed:
	pnpm run db:seed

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
	pnpm run verify-user "$${VERIFY_USER_EMAIL}"
