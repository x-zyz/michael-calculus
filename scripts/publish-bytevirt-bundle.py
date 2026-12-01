"""Verify and install the public Calculus bundle on the private update host."""
import base64
import fcntl
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path("/opt/apphub/apps/site/updates/calculus-publisher/calculus/stable/android")
KEY = Path("/etc/calculus-updates/manifest-public.der")


def decode(value):
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def verified_manifest(envelope):
    message = json.loads(envelope)
    header = json.loads(decode(message["protected"]))
    if header != {"alg": "RS256", "kid": "calculus-stable-android-1"}:
        raise ValueError("Unexpected manifest signing identity")
    with tempfile.TemporaryDirectory() as temporary:
        signature = Path(temporary) / "signature"
        signature.write_bytes(decode(message["signature"]))
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-keyform", "DER", "-verify", str(KEY),
             "-signature", str(signature)],
            input=f'{message["protected"]}.{message["payload"]}'.encode("ascii"),
            check=True,
        )
    return json.loads(decode(message["payload"]))


def atomic_write(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        try:
            file.write(data)
            file.flush()
            os.fchmod(file.fileno(), 0o644)
            os.fsync(file.fileno())
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def publish(bundle):
    if len(bundle) > 256 * 1024 * 1024 + 65544 or bundle[:4] != b"BVU1":
        raise ValueError("Invalid Calculus update bundle")
    manifest_size = int.from_bytes(bundle[4:8], "big")
    if not 0 < manifest_size <= 65536 or len(bundle) <= 8 + manifest_size:
        raise ValueError("Invalid manifest length or missing APK")
    manifest, apk = bundle[8:8 + manifest_size], bundle[8 + manifest_size:]
    payload = verified_manifest(manifest)
    build = payload["build"]
    if (payload["schema"], payload["app"], payload["channel"], payload["platform"], payload["status"]) != (
        1, "calculus", "stable", "android", "release"
    ) or type(build) is not int or not 0 < build <= 2_100_000_000 or payload["sequence"] != build:
        raise ValueError("Invalid Calculus release metadata")
    if datetime.fromisoformat(payload["expires_at"]) <= datetime.now(timezone.utc):
        raise ValueError("Expired update manifest")
    asset = payload["asset"]
    digest = hashlib.sha256(apk).hexdigest()
    if asset != {
        "arch": "universal", "format": "apk", "identity": "com.michael.calculus",
        "signer_sha256": "8d7d3a0c3cccb6130ce83dc1d71c7c9721d4266c085f5a68f4b9df8027751706",
        "size": len(apk), "sha256": digest,
        "url": f"/calculus/stable/android/releases/{build}/package.apk",
    }:
        raise ValueError("APK does not match the signed manifest")
    ROOT.mkdir(parents=True, exist_ok=True)
    latest = ROOT / "latest.json"
    with (ROOT / ".publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if latest.exists():
            previous = verified_manifest(latest.read_bytes())
            if previous["sequence"] > build or (
                previous["sequence"] == build and previous["asset"] != asset
            ):
                raise ValueError("Refusing a rollback or replacement of an immutable package")
        target = ROOT / "releases" / str(build) / "package.apk"
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
                raise ValueError("Existing package differs from the signed APK")
        else:
            atomic_write(target, apk)
        atomic_write(latest, manifest)
    print(f'Published Calculus {payload["version"]}, sequence {build}, SHA-256 {digest}')


if __name__ == "__main__":
    path = Path(sys.argv[1])
    if path.stat().st_size > 256 * 1024 * 1024 + 65544:
        sys.exit("Bundle exceeds the maximum size")
    publish(path.read_bytes())
