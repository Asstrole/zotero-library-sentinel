PROFILE ?= $(ZOTERO_PROFILE)

.PHONY: all build test install clean

all: build

build:
	python3 build.py

test:
	node --test test/*.test.js

install:
	python3 build.py --install "$(PROFILE)"

clean:
	rm -f zotero-library-sentinel.xpi
