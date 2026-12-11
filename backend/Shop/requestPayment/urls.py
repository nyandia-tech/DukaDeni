from django.urls import path
from requestPayment import views

urlpatterns = [
    #Mpesa URLs
    path("pay/", views.mpesa_payment, name="mpesa_payment"),
    path("status/<uuid:payment_id>/", views.mpesa_payment_status, name="mpesa_payment_status"),
    path("callback/", views.mpesa_callback, name="mpesa_callback"),
    
]