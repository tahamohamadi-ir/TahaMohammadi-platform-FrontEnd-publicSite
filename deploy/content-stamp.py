"""Print a fingerprint of everything the public site shows (run in `manage.py shell`).

For every concrete content model (LifecycleMixin) it takes the number of public
rows and their newest `updated_at`. Publishing, unpublishing, editing published
content or a scheduled item going live changes the fingerprint; draft edits do
not. `deploy-production.yml` stores it after a deploy and `rebuild-on-content-
change.yml` compares against it to decide whether the site needs a rebuild.
"""

import hashlib

import apps.api.admin_api  # noqa: F401  (loads the app wiring the shell needs)
from django.apps import apps as registry
from django.db.models import Count, Max

from apps.content.models import LifecycleMixin

parts = []
for model in sorted(registry.get_models(), key=lambda m: m._meta.label):
    if issubclass(model, LifecycleMixin) and not model._meta.abstract:
        agg = model.objects.public().aggregate(n=Count("pk"), u=Max("updated_at"))
        newest = agg["u"].isoformat() if agg["u"] else "-"
        parts.append(f"{model._meta.label}:{agg['n']}:{newest}")
print("CONTENT_STAMP=" + hashlib.sha256("\n".join(parts).encode()).hexdigest())
