import pytest
from pydantic import ValidationError

from app.modules.monitor.routes import LayoutConfig


def test_layout_supports_ema_defaults_and_price_scale_settings():
    config = LayoutConfig(
        indicators=["ema_5", "ema_10", "ema_20", "ema_50", "ema_100", "ema_200"],
        logarithmic=True,
        auto_scale=False,
    )
    assert config.logarithmic and not config.auto_scale
    assert LayoutConfig.model_validate_json(config.model_dump_json()) == config


def test_layout_rejects_undefined_indicators_and_invalid_macd():
    with pytest.raises(ValidationError):
        LayoutConfig.model_validate({"indicators": ["guessed_bos"]})
    with pytest.raises(ValidationError):
        LayoutConfig(macd_fast=26, macd_slow=12)
