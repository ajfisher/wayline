.PHONY: lint lint-fix test check hooks
.NOTPARALLEL:

lint:
	npm run lint

lint-fix:
	npm run lint:fix

test:
	npm test

check:
	npm run check

hooks:
	node scripts/install-hooks.mjs
