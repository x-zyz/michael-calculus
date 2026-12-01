# Calculus Android 稳定更新

公网入口为 [Android 稳定更新清单](https://update.0979019203.top/calculus/stable/android/latest.json)。AppHub Caddy 从本机的 `/opt/apphub/apps/site/updates/calculus-publisher` 读取 Calculus 更新文件。v1.7.1（序列 55）是迁移后的首个版本。

## 准备制品

正式 APK 继续由 `release.yml` 使用固定证书签名。仓库变量 `CALCULUS_AUTO_PUBLISH_LEGACY=true` 时，该工作流会准备同版本的 `calculus-update-<tag>` 制品。也可为已发布的版本单独执行准备工作流。

```powershell
$tag = 'v1.7.1'
gh workflow run bytevirt.yml --ref main -f "release_tag=$tag"
gh run watch <run-id> --exit-status
gh run download <run-id> -n "calculus-update-$tag" -D .
```

制品只含已签名的清单和正式 APK。清单签名私钥保留在 GitHub Actions Secrets。VPS 通过从 Android 源码导出的固定公钥 `/etc/calculus-updates/manifest-public.der` 验签。

## 部署与回读

在已接入私网的管理机上，用已验证的 SSH 主机指纹和现有密钥经 SFTP 上传 `.bvu` 到 VPS 的私有目录。在 VPS 上执行以下命令。发布器将 APK 写入序列专属目录，校验成功后再原子替换 `latest.json`。重复部署同一制品可重试。

```bash
sudo python3 /usr/local/sbin/calculus-publish-bundle /path/to/calculus-1.7.1.bvu
```

从可访问公网更新域名的网络执行制品回读。

```powershell
node scripts/verify-bytevirt-public.mjs ./calculus-1.7.1.bvu
```

如果发布器需要重新安装，将仓库中的 `scripts/publish-bytevirt-bundle.py` 复制为 VPS 上的 `/usr/local/sbin/calculus-publish-bundle`，并保持由 root 管理。部署工作流无需访问公网 SSH。

## 回滚

迁移前的 Caddy 配置已备份在 VPS 的 root 私有目录。配置回滚时，先用 `caddy validate` 检查完整候选，再把备份内容写回现有的 Caddyfile 并执行 `caddy reload`。Caddyfile 按单文件绑定挂载，写回需要保留原文件 inode。迁移后的客户端可能已记录更高序列，恢复旧代理只适用于流量应急。版本修复应使用更高序列，并保留已发布序列的 APK。
