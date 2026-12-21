//! Rules shared by every RegenAI Shopify Function.
//!
//! The values live in `rules.json`; `build.rs` checks them and turns them into
//! the constants included here. Change a rule there, not in a Function.

#![cfg_attr(not(test), no_std)]

pub mod rules {
    include!(concat!(env!("OUT_DIR"), "/rules.rs"));
}

/// Known tags in a comma-separated metafield, in the order given.
/// Unknown values are ignored.
pub fn known_tags(raw: &str) -> impl Iterator<Item = &'static (&'static str, &'static str)> + '_ {
    raw.split(',').filter_map(|part| {
        rules::CONTRAINDICATIONS
            .iter()
            .find(|(tag, _)| *tag == part.trim())
    })
}

/// B2B company tier from the metafield `regenai.tier`. A later tier is higher.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct CompanyTier(usize);

impl CompanyTier {
    pub fn parse(raw: &str) -> Option<Self> {
        rules::COMPANY_TIERS
            .iter()
            .position(|(name, _)| *name == raw.trim())
            .map(Self)
    }

    /// Base discount for this tier, in whole percent.
    pub fn base_discount_pct(self) -> u32 {
        rules::COMPANY_TIERS[self.0].1
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_tags_trims_and_ignores_unknown_values() {
        let found: Vec<_> = known_tags(" pregnant ,frostbite,pacemaker").collect();
        assert_eq!(
            found,
            [&("pregnant", "pregnancy"), &("pacemaker", "pacemaker")]
        );
        assert_eq!(known_tags("").count(), 0);
    }

    #[test]
    fn tiers_parse_and_rise() {
        let tier = |name| CompanyTier::parse(name).unwrap();
        assert_eq!(tier("bronze").base_discount_pct(), 5);
        assert_eq!(tier(" platinum ").base_discount_pct(), 20);
        assert!(tier("gold") > tier("silver"));
        assert_eq!(CompanyTier::parse("diamond"), None);
    }
}
