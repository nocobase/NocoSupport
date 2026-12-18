---
function: Docker installation
---

```json
[
  {
    "key": "installation.default",
    "title": "Install NocoSupport on the default local address",
    "expected": "The installer reports a successful start when NocoSupport is ready on 127.0.0.1.",
    "requires": ["docker"]
  },
  {
    "key": "installation.interface",
    "title": "Install NocoSupport on a specific network interface",
    "expected": "The installer reports a successful start when the selected non-loopback address serves NocoSupport, even if nothing listens on localhost.",
    "requires": ["docker"]
  },
  {
    "key": "installation.ipv6",
    "title": "Run NocoSupport on IPv6 loopback",
    "expected": "The installer reports a successful start when NocoSupport is ready on ::1 with no IPv4 listener.",
    "requires": ["docker"]
  }
]
```
