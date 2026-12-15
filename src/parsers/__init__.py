"""Readers that turn the purchase register and the GSTR-2B JSON into Invoice records."""

from .gstr2b import load_gstr2b
from .invoice import Invoice
from .purchase_register import load_purchase_register

__all__ = ["Invoice", "load_gstr2b", "load_purchase_register"]
