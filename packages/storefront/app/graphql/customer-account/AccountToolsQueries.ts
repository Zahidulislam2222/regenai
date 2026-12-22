// The Customer Account API only ever returns the signed-in customer's own data.
// https://shopify.dev/docs/api/customer/latest
export const CUSTOMER_ID_QUERY = `#graphql
  query CustomerId {
    customer { id }
  }
` as const;

export const CUSTOMER_ADDRESSES_QUERY = `#graphql
  query CustomerAddresses($first: Int!) {
    customer {
      defaultAddress { id }
      addresses(first: $first) {
        nodes {
          id firstName lastName company address1 address2 city territoryCode zoneCode zip phoneNumber
          formatted
        }
        pageInfo { hasNextPage }
      }
    }
  }
` as const;

export const CUSTOMER_ADDRESS_CREATE = `#graphql
  mutation CustomerAddressCreate($address: CustomerAddressInput!, $defaultAddress: Boolean) {
    customerAddressCreate(address: $address, defaultAddress: $defaultAddress) {
      customerAddress { id }
      userErrors { field message }
    }
  }
` as const;

export const CUSTOMER_ADDRESS_UPDATE = `#graphql
  mutation CustomerAddressUpdate($addressId: ID!, $address: CustomerAddressInput, $defaultAddress: Boolean) {
    customerAddressUpdate(addressId: $addressId, address: $address, defaultAddress: $defaultAddress) {
      customerAddress { id }
      userErrors { field message }
    }
  }
` as const;

export const CUSTOMER_ADDRESS_DELETE = `#graphql
  mutation CustomerAddressDelete($addressId: ID!) {
    customerAddressDelete(addressId: $addressId) {
      deletedAddressId
      userErrors { field message }
    }
  }
` as const;

export const CUSTOMER_EXPORT_PROFILE_QUERY = `#graphql
  query CustomerExportProfile($first: Int!) {
    customer {
      id displayName firstName lastName creationDate tags
      emailAddress { emailAddress marketingState }
      phoneNumber { phoneNumber marketingState }
      defaultAddress { id }
      addresses(first: $first) {
        nodes {
          id firstName lastName company address1 address2 city province country zip phoneNumber
        }
        pageInfo { hasNextPage }
      }
    }
  }
` as const;

export const CUSTOMER_EXPORT_ORDERS_QUERY = `#graphql
  query CustomerExportOrders($first: Int!, $after: String, $lineItems: Int!) {
    customer {
      orders(first: $first, after: $after, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          id name processedAt financialStatus note
          totalPrice { amount currencyCode }
          totalRefunded { amount currencyCode }
          shippingAddress { formatted }
          lineItems(first: $lineItems) {
            nodes { title quantity price { amount currencyCode } }
            pageInfo { hasNextPage }
          }
        }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
` as const;
