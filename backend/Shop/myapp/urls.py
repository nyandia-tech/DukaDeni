from django.urls import path

from . import ledger_views, views

urlpatterns = [
    path("ledger/", ledger_views.get_ledger, name="get-ledger"),
    path("ledger/import/", ledger_views.import_legacy_ledger, name="import-ledger"),
    path("customers/", ledger_views.create_customer, name="create-customer"),
    path("customers/<uuid:customer_id>/", ledger_views.update_customer, name="update-customer"),
    path("sales/", ledger_views.create_sale, name="create-credit-sale"),
    path("reminders/send/", views.send_reminders, name="send-reminders"),
]
