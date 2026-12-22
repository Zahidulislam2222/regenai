//! Turns `rules.json` into constants, so the Functions carry no JSON parser
//! and an invalid rule stops the build instead of reaching a checkout.

use serde::Deserialize;
use std::{collections::HashSet, env, fs, path::Path};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Rules {
    contraindications: Vec<Contraindication>,
    contraindication_message: String,
    delivery: Delivery,
    discounts: Discounts,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Contraindication {
    tag: String,
    label: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Delivery {
    restricted_device_class: String,
    express_terms: Vec<String>,
    signature_tags: Vec<String>,
    signature_label: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Discounts {
    total_cap_percent: u32,
    company_tiers: Vec<Tier>,
    volume_steps: Vec<Step>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Tier {
    name: String,
    percent: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Step {
    subtotal_cents: u64,
    points: u32,
}

fn check(rules: &Rules) {
    let tags: HashSet<_> = rules
        .contraindications
        .iter()
        .map(|rule| &rule.tag)
        .collect();
    assert_eq!(
        tags.len(),
        rules.contraindications.len(),
        "duplicate contraindication tag"
    );
    for rule in &rules.contraindications {
        assert!(
            !rule.label.trim().is_empty(),
            "a contraindication needs a label"
        );
        assert!(
            !rule.tag.is_empty() && !rule.tag.contains(|c: char| c == ',' || c.is_whitespace()),
            "tags are read from a comma-separated list"
        );
    }
    for part in ["{product}", "{condition}"] {
        assert!(
            rules.contraindication_message.contains(part),
            "message must name {part}"
        );
    }
    let delivery = &rules.delivery;
    assert!(
        !delivery.signature_label.trim().is_empty(),
        "signature label is empty"
    );
    assert!(
        !delivery.restricted_device_class.trim().is_empty(),
        "device class is empty"
    );
    for term in &delivery.express_terms {
        assert!(
            !term.trim().is_empty() && *term == term.to_lowercase(),
            "express terms are lowercase"
        );
    }
    for tag in &delivery.signature_tags {
        assert!(
            tags.contains(tag),
            "signature tag {tag} is not a known contraindication"
        );
    }
    let discounts = &rules.discounts;
    assert!(
        discounts.total_cap_percent <= 100,
        "discount cap is above 100%"
    );
    assert!(
        discounts
            .company_tiers
            .windows(2)
            .all(|pair| pair[0].percent < pair[1].percent),
        "company tiers must rise"
    );
    assert!(
        discounts
            .company_tiers
            .iter()
            .all(|tier| tier.percent <= discounts.total_cap_percent),
        "a tier is above the cap"
    );
    assert!(
        discounts.volume_steps.windows(2).all(|pair| {
            pair[0].subtotal_cents < pair[1].subtotal_cents && pair[0].points < pair[1].points
        }),
        "volume steps must rise"
    );
}

fn main() {
    println!("cargo:rerun-if-changed=rules.json");
    println!("cargo:rerun-if-changed=build.rs");
    let source = fs::read_to_string("rules.json").expect("rules.json is readable");
    let rules: Rules = serde_json::from_str(&source).expect("rules.json is valid");
    check(&rules);

    let contraindications: Vec<_> = rules
        .contraindications
        .iter()
        .map(|rule| (rule.tag.as_str(), rule.label.as_str()))
        .collect();
    let tiers: Vec<_> = rules
        .discounts
        .company_tiers
        .iter()
        .map(|tier| (tier.name.as_str(), tier.percent))
        .collect();
    let steps: Vec<_> = rules
        .discounts
        .volume_steps
        .iter()
        .map(|step| (step.subtotal_cents, step.points))
        .collect();
    let generated = format!(
        "/// Contraindication tag and the words shown to the buyer.\n\
         pub const CONTRAINDICATIONS: &[(&str, &str)] = &{contraindications:?};\n\
         pub const CONTRAINDICATION_MESSAGE: &str = {:?};\n\
         pub const RESTRICTED_DEVICE_CLASS: &str = {:?};\n\
         pub const EXPRESS_TERMS: &[&str] = &{:?};\n\
         pub const SIGNATURE_TAGS: &[&str] = &{:?};\n\
         pub const SIGNATURE_LABEL: &str = {:?};\n\
         pub const TOTAL_DISCOUNT_CAP_PCT: u32 = {};\n\
         /// Company tier and base discount, lowest first.\n\
         pub const COMPANY_TIERS: &[(&str, u32)] = &{tiers:?};\n\
         /// Subtotal in cents and the points it adds, lowest first.\n\
         pub const VOLUME_STEPS: &[(u64, u32)] = &{steps:?};\n",
        rules.contraindication_message,
        rules.delivery.restricted_device_class,
        rules.delivery.express_terms,
        rules.delivery.signature_tags,
        rules.delivery.signature_label,
        rules.discounts.total_cap_percent,
    );
    let target = Path::new(&env::var("OUT_DIR").expect("OUT_DIR is set")).join("rules.rs");
    fs::write(target, generated).expect("rules.rs is writable");
}
